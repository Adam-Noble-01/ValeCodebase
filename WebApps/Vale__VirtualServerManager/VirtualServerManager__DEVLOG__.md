# Vale Virtual Server Manager: DEVLOG


## Version 0.17.5, 17-Dec-2026: Sign-In Screen Clarity, IP Blacklist and Known Devices

**Why:** an automated Zenlayer scanner (`98.96.240.227`) hit the raw VPS IP on 16-Dec-2026 and triggered `ValeShared__ActivityLog__.js` on the Gallery login page before any sign-in check ran, showing up in tab 05 as a green `OPENED Opened ValeVision Gallery` for an External Guest. Adam asked to make unsigned login-page loads unmistakable, add a persistent IP blacklist JSON wired into nginx, and add a known-devices JSON so recognised employee IPs/devices show friendly labels (such as "Employee's Device") in tabs 05 and 06.

**Changes:**
- **Sign-in screen clarity (`ValeShared__Activity__.py` 1.2.5, `Ui__Activity__.js`):** unsigned `app.open` / `app.resume` reports on sign-in-only apps (`gallery`, `lantern`, `aura`, `valespec`) or client-link apps without `?share=` (`valevision3d`, `theia`, `detaillibrary`) now record `app.signin-screen` / `app.signin-resume` ("Loaded `<App>` sign-in screen (not signed in)"). Tab 05 renders both new and historical unsigned gated rows with a calm `SIGN-IN SCREEN` badge and updated wording, and Insights leaves them out of real app opens and client visits.
- **IP Blacklist (`Server__UserAccountData/UserAccountData__IpBlacklist__.json`, `SyncEngine__.py`):** private (git-ignored, nginx-hidden, synced with `useraccounts`), validated against loopback, broad CIDRs and Vale's office IP (`80.209.181.36`). `Na__Routes__Render` emits both direct-to-VPS `deny` lines and Cloudflare `if ($http_cf_connecting_ip ~* ...)` 403 checks; `nginx-apply` verifies a blocked IP returns 403. CLI: `engine blacklist [list | add | remove]`. Tab 03 shows the active count; tab 05 shows a red `BLOCKED` badge on matching IPs.
- **Known Devices (`Server__UserAccountData/UserAccountData__KnownDevices__.json`, `SyncEngine__.py`, `Ui__Activity__.js`, `Ui__Analytics__.js`):** private register (`DEV00000001` ...) mapping IP addresses, CIDRs and `vale_device` IDs to friendly labels and categories (`Employee's Device`, `Office Network`, etc.). Unsigned events in tabs 05 and 06 show the device label and category instead of External Guest (signed-in events always keep their signed-in user); personal devices linked to the PC's user follow *Hide my actions*. CLI: `engine known-devices [list | add | remove]`.


## Version 0.17.4, 08-Dec-2026: A Push Restarts the APIs It Changed

**Why:** a push never restarted an API, so a service kept running the code it had loaded beside newer files on disk. The
Detail Library API pushed on 04-Dec-2026 was never restarted, and on 08-Dec a save on the live site rebuilt the master index
by the old code's rules: all 38 profiles left the index and the roof vent lost every swept member (Detail Library lesson
L072).

**Changes:**
- **The engine's agent (`SyncEngine__.py`, `mode_apply` and `mode_undo`):** once the files are in place and the deploy stamp
  is written, it restarts every `vale@` service whose `WorkingDirectory` (from `systemctl show`) is the
  `Server__Api/Api__<X>` folder of a changed `.py`. A `.py` in `Api__Shared` restarts every `vale@` service. Content, JSON,
  `.venv` and `__pycache__` restart nothing, and a stopped service is left stopped.
- **Each restart:** `sudo -n systemctl restart <unit>`, then up to 30 s for `active` and 2 s more to prove it stayed up.
- **Reported:** the result's `restarts` (unit, state, error), a `restart` line in `sync.log` for each, the console's JSON,
  the window's toast and the mapping's row note.
- **A failed restart never fails or rolls back the push.** It is reported loudly instead: the result's `warning`, `!!` in
  the console, a red toast and "RESTART FAILED" in the row.
- **Not covered:** the explorer's Delete of API code, and `pip install -r` after `requirements.txt` changes (a restart that
  needs a new package fails and says so).
- **Version in the page and the local server:** the engine is loaded once, at start, so a manager still running 0.17.3
  shows the restart note, and its pushes restart nothing until it is restarted.

**Tested offline (no push, nothing restarted):**
- The agent's own source, run with `systemctl` and `sudo` faked, against three plans: one Detail Library `.py` restarts only
  `vale@ValeVision__DetailLibrary`; an `Api__Shared` `.py` restarts every running service and leaves a stopped one stopped;
  content only makes no `systemctl` call. Also: a failed restart, a service that never comes up, a missing `systemctl`, and a
  folder no service runs from.
- A whole push and its undo through the real boot line, JSON line and tar stream on a temporary root.
- The live server's real `systemctl` output (read only) parsed by the same code.
- A read-only compare of `server-api` scoped to the Detail Library ran the new agent on the server's Python 3.12.3.


## Version 0.17.3, 02-Dec-2026: ValeVision Detail Library in User Activity and User Analytics

**Asked:** Adam, 02-Dec-2026: "Add server support for vale detail library and report users key actions when using the
app." The Detail Library v0.6.3 reports its key actions (`Na__DetailLibrary__ActivityLog__.js`); these tabs now read them.

**Changes:**
- **Tab 05 (`Ui__Activity__.js`):** `/detail-library/` names the app for a copied link; `source.download` (a CAD file the
  Detail Library hands out) is a Download, not a Save; Insights also counts Used a tool (`tool.use`), Searched
  (`search.use`), Downloaded a CAD file (`source.download`) and Saved a client demo (`demo.save`), for every app.
- **The Detail Library's client links:** the ledger holds only the first 8 characters of their token, never the whole key
  (its API records 8, and its page sends 8: `ValeShared__ActivityLog__.js` 1.2.1 `data-link-prefix`, `ValeShared__Activity__.py`
  1.2.4). A link's creation, opens, refusals and what its visitors did still join in one row in Generated links; with only
  8 characters known, no address is shown.
- **Tab 06 (`Ui__Analytics__.js`):** the cards titled ValeVision 3D (how fast 3D models load, the median load, how long a
  visit lasts and how active) count only ValeVision 3D's `model.open` and `visit.summary`, now that the Detail Library
  sends both. A new card, Client journey in ValeVision Detail Library: visited, saw a 3D detail, chose a saved view, used
  a 3D tool, explored for a minute. The client-link and exploring tiles' tips name it.
- Version in the page and the local server: a manager still running 0.17.2 shows the restart note.


## Version 0.17.2, 02-Dec-2026: App Paths, a Link Straight Into an App's Tab

**Asked:** Adam, 02-Dec-2026, for the Detail Library: "add url support to take you to detail-library/details,
detail-library/components, detail-library/products, detail-library/client-demo/thenthedemoquery,
detail-library/resources / So you can get straight into a tab".

**Changes:**
- An app route may carry `AppPaths`, names under its path that open its entry page while the address stays
  (`01__AppData/VirtualServerManager__UrlRoutes__.json`; edited in the file, as the library lists are). Each route's
  names render as one regex location, `location ~ ^/detail-library/(?:details|components|...)(?:/[^/]*)?/?$ { rewrite ^
  /detail-library/index.html last; }`: one more segment is allowed (`/client-demo/DMO-64135-A1B2`), and the rewrite
  lands in the route's own alias, so nginx sends the page as `text/html`. The deny rules come first in the body, so they
  still win. The app reads the path itself.
- Validated as lowercase names (letters, digits, hyphens), never `api`, none twice. An apply probes and records each.
- `Server__DeveloperTools/ValeDev__LocalServer__.py` 1.2.1 serves the same paths on the PC (8030), and the Detail
  Library testing server 1.0.1 (8033, 8046+) injects its overlay there too.
- The detaillibrary route names details, components, products, resources, client-demo and client-demos.
- Version only in the page and the local server: a manager started before this renders the old body (it loads the engine
  once), so its version note asks for a restart before tab 03's Apply.


## Version 0.17.1, 26-Nov-2026: The Layout Editor Viewport Cache Is Never Synced

**Asked:** ValeVision 3D v2.99.10's viewport cache: "a layout editor cache folder on the actual server" for what one machine
works out for a sheet's viewports, so the next person loads it.

**Changes:**
- The projects mapping excludes `ServerData__LayoutEditor__ViewportCache/` (`01__AppData/VirtualServerManager__SyncMap__.json`).
  The folder is written by the ValeVision 3D API on the server, can be emptied at any time, and is never wanted on the PC:
  Collect leaves it there, Push never sends one, and Compare does not list it. Without the rule its `ServerData__` name
  matches no lane pattern, so it would take the mapping's shared lane (both ways).
- nginx needs nothing new: its deny rule for `UserData`, `UserConfig`, `ServerData` and `Revisions` folders already refuses
  the folder by URL; the API streams each file to signed-in staff.

## Version 0.17.0, 18-Nov-2026: Tab 06, User Analytics (D3)

**Asked:** "Build a User Analytics tab which contains charts, visuals etc for robust at a glance analytics for both
Vale Staff and external users. Use a decent library like D3 but download a authored vendored version locked version
and save it in the project in my style." Objective: "the most robust server analytics chart dashboard ever for the
Vale Server".

**The library:** D3 7.9.0 in `04__Lib__ThirdParty__VersionLocked/01__Vendor__D3__v7.9.0/` (`dist/d3.min.js` loaded,
`dist/d3.js` kept for reading, the ISC licence, `package.json`, the upstream README), with `Vale__VersionLock__README__.md`
and the folder's `Vale__Dependencies__VersionLock__README__.md`, as ValeVision 3D and Lantern Designer pin three.js.
- Downloaded from the npm registry and checked twice: the tarball against the registry's sha512 and sha1, and both
  `dist` files against cdnjs's SRI hashes.
- 7.9.1 and 7.9.2 were left out on purpose: both appeared on 03-Nov-2026 from a new CI publishing pipeline, 15 days
  before. 7.9.0 is the release its author published himself (12-Mar-2024).

**The page** (`Ui__Analytics__.js`, `Ui__AnalyticsCharts__.js`, `App__.html`, the CSS):
- Sixth tab, *User analytics*: 12 sections, 24 cards, 8 headline tiles (README, tab 06).
- The same two colours as Insights for the two audiences (staff orange, clients blue; colour-blind checks: CVD dE
  24.7, normal-vision dE 33.6). Heatmaps and the staff strip use each audience's own light-to-dark ramp (lightness
  checked monotone); the journeys use the client blue as an ordinal ramp stepped evenly in Lab (each step at least
  0.06 lighter, the lightest at least 2:1 on white). Refusals wear the reserved critical red with a ⚠, never beside the
  staff orange (the two failed the normal-vision floor, dE 10.8, so they never share a chart).
- Marks: columns at most 24 px, list bars 12 px, 2 px gaps, only the data end rounded; hairline grid; text never in a
  series colour. One hover tip (values first, line keys), on keyboard focus too. Every card has a table twin.
- The 3D load-time trend is on a log scale: one 4½-minute load (a background tab) flattened the daily medians to the
  floor on a linear scale.
- Cards draw independently: one that throws says so in its own card.

**Shared with tab 05** (`Ui__Activity__.js` 0.17.0): `Vsm.Activity.Shared` (who is who, the kinds, the Insights
features, Hide my actions) and `Vsm.Activity.ShowInLedger({ find, app, who, period, hideMe })`.

**The server** (`LocalServer__.py` 0.17.0, `SyncEngine__.py` 0.17.0): `GET /api/activity` takes `&limit=` (the engine's
`Na__Activity__Payload(limit=)`, up to `NA__ACTIVITY__LIMIT_MAX` 400,000; tab 05 still gets 20,000), and the local
server serves `04__Lib__ThirdParty__VersionLocked` (`.js` only: the README and licence answer 404).

**Checked** in a sandbox copy on port 8027 (its own gateway state and sync ledger, a fake ssh that always fails),
reading the real ledger: every period (today, 7, 30, 90 days, 12 months, everything, October) draws with no card
errors in 21 to 41 ms; the 4 to 11 Nov headline numbers match a separate Python count of the raw ledger exactly
(543 against 553 events, 6 against 4 staff, 16 against 35 client devices, 10 against 17 opens, median load 1.2 against
1.3 s, 3 refused); one designer's 295 events in 30 days match tab 05 through *Show in ledger*; a search that matches
nothing leaves tidy empty cards; 1100 px stacks the cards.

## Version 0.16.2, 06-Nov-2026: Exports Listed in Insights

**Asked:** report Download Image, the Drawing Editor PDF and the Layout Editor sheet PDF, and no other export.

**Changes:**
- A Layout Editor sheet PDF now arrives as `drawing.export` (was `file.download`), with Detail.Kind "Layout Editor
  sheet"; the Drawing Editor's PDF has Kind "Full layout" or "Image only". Download Image stays `image.export`.
- Insights has a "What people produced" card (Kind: what) above the images list.
- Reported by ValeVision 3D v2.90.0's `Na__AppUtils__ExportReport__.js`. No ledger change: `ValeShared__Activity__.py`
  1.2.2 (live since 08:27 UTC) already takes both actions.

## Version 0.16.1, 06-Nov-2026: Drawing PDF Exports in Tab 05

**Asked:** an action for when someone exports a PDF from ValeVision 3D's Drawing Editor (the simple page layout that
bakes one picture).

**Changes:**
- The ledger's new action `drawing.export` ("Exported a drawing PDF"; Target the layout name; Detail Kind "Full layout"
  or "Image only", and File) shows with the Export badge, so the "Image and PDF exports" filter (was "Image exports") finds it.
- Insights lists "Exported a drawing PDF" among the features used.
- Reported by `Na__PageLayoutSystem__PdfExport__A3__.js` 2.4.0 and taken by `ValeShared__Activity__.py` 1.2.2.

## Version 0.16.0, 05-Nov-2026: A Route Can Point Into a Folder of Apps

**Asked:** "Make a proxy for this so this URL loads the app: https://app.valegardenhouses.com/disto-app". The app is
`Vale__UtilityApps/MiniApp__DistoImageMapper`, and a route's target had to be a folder at the top of the mirror.

**Changes:**
- `Na__Routes__Validate`: a target may be a path of folders, each segment still plain characters with no leading dot, the
  first never `Server__`. So `..`, hidden folders and every `Server__` path are still refused (17 cases checked).
- The agent's `deploy_note`: a changed file takes the route of the longest route folder that holds it, so a nested app's
  stamp lists `/disto-app/...`. Without this, `ValeShared__AppUpdate__.js` would never see its pushes. Top-level apps are
  unchanged.
- `Na__Server__Routes` (tab 03's folder list): a top-level folder with no page of its own also lists its sub-folders
  that have one, so the nested target shows in the dropdown rather than the first option showing against it.
- `Na__Engine__UnmappedFolders` (tab 02's "not synced yet" buttons): a folder that holds a mapping is no longer offered. The
  button "+ Vale__UtilityApps" would have mapped the whole folder, and so pushed `100__TesttingInput`, which only the app's own
  mapping excludes. The unmapped apps inside are offered by their path instead.
- New mapping `distoimagemapper`, new route `/disto-app/`.

**Checked** in a sandbox with a fake ssh, through the real engine and agent: the push reaches the nested folder and leaves
`100__TesttingInput`, `.md`, `.py` and `.bat` behind, and the stamp names the nested and a top-level app by their routes.

## Version 0.15.0, 28-Oct-2026: Restart Manager (One-Click Restart From the App)

**Asked:** after the version banner said "restart the server", Adam wanted a button by Server status / Snapshot
user data / Settings, so a restart never needs the .bat again.

**The page** (`Ui__Core__.js`, `App__.html`, the CSS):
- **Restart manager** in the header, after Settings. Its tooltip says it restarts this app's local server on this
  PC, and that the Vale server is not touched.
- The version banner gets its fix as a button, rebuilt only when the version changes: **Restart now** when the
  server is older than the page, **Reload page** when the page is older.
- `Vsm.Restart`:
  - refuses while a job runs;
  - turns its buttons off and sets the pill to "Restarting manager…";
  - posts `/api/restart`, then checks `/api/state` every 500 ms for a new pid (up to 30 s);
  - then toasts "Restarted: manager 0.15.0", or says what it saw last: the old copy still running ("the new copy
    did not take over"), or no answer (see the log, or run the .bat).
  - Jobs (`Vsm.Operate`) wait while it restarts, and the offline banner stays down for the moment the port is
    free. A server older than 0.15.0 answers 404, and the toast says to run the .bat once.

**The server** (`LocalServer__.py`):
- `POST /api/restart`, with the same Host, `X-Vale-Manager` and JSON checks as every POST:
  - 409 while a job or a users save runs (`Na__Server__BusyLabel`, now shared with `/api/shutdown`);
  - otherwise it starts the next copy and answers `{ok, version, pid}`. That copy is detached: pythonw,
    `--port <same> --silent --log-file <same, or VirtualServerManager__Startup.log> --restart`, run from the app
    folder, `DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP`, and out of any job object when Windows allows it.
  - Its stdout and stderr go to the log from the first line, so an import error in new code is written there.
- The next copy's own `--restart` asks this copy to `/api/shutdown` and waits for the port. So new code that cannot
  start leaves the old copy serving.
- `/api/state` gains `pid` and `started`.
- The log's over-5-MB rotation is skipped while the old copy still holds the file open (it rotates next time).

**Versions:** `NA__SERVER__VERSION`, `Vsm.PageVersion` and the service worker's cache
(`vale-virtual-server-shell-v0.15.0`) all moved to 0.15.0 together.

## Version 0.14.0, 28-Oct-2026: The Library Gate (nginx auth_request for Project Files)

**Asked:** stop nginx serving a project's ValeVision 3D model files and its `ProjectData__<id>__.json` (and Theia's
MP4s, same hole) to anyone who knows the address: open them only for a Vale sign-in or a live client link to THAT
project. **Adam's choices (asked first):** also Theia's videos (a limited link opens only its own videos) and Theia's
data file (blocked for everyone); scene thumbnails, Gallery images and Theia posters stay public; the lists live in
the routes file, shown read-only in tab 03; checked with a local nginx and a server dry run.

**Routes file** (`VirtualServerManager__UrlRoutes__.json`): an app route may carry `LibraryProtected` and
`LibraryHidden`, paths inside every library project. Set on 28-Oct-2026:
- valevision: `ProjectData__*.json`, `ValeVision3D/Content__3dModel__GlbFiles/`, `Content__3dModel__AppGenerated/`,
  `Content__SitePlanData/`;
- theia: `ValeVision__TheiaVideo/Content__VideoFiles/`; hidden `ValeVision__TheiaVideo/AppData__VideoData/`.

**Engine** (`Na__Routes__Render`, `Na__Routes__LibraryRegex`, `Na__Routes__Validate`, `Na__Engine__Nginx`, the
agent's `mode_nginx`):
- each route's protected list is one regex location below the never-served denies:
  `set $vale_library_path $uri; auth_request /_vale_library_access/<route>; add_header Cache-Control "private,
  no-cache" always;`. The internal location proxies `GET /api/library-access` on the route's API port with the
  path in `X-Vale-Library-Path` (no body). A 2xx sends the file (byte ranges as before), 401 / 403 go back as
  they are, anything else is a 500. `private` keeps Cloudflare from ever keeping a copy;
- hidden paths, and the protected paths of a route switched off, are one `return 404` location;
- validation: lists of paths (letters, digits, `_ . - *` and `/`, no `.` or `..`), each in one route only, and an
  enabled route's protected paths need its API proxy on;
- Apply also probes each protected path in a project that does not exist (`must_401`) and restores the previous
  files when one answers anything else, so an API not yet restarted with the route can never leave files
  refusing everyone.

**Tab 03:** an app route's card shows its library rules, read-only (`Vsm__LibraryRow`). The draft keeps them
through every save, as it keeps every key: reload the tab before saving if the file changed under it.

**The other halves** (outside this app): `Api__Shared/ValeShared__LibraryGate__.py` 1.0.0 (the question, the
answer, the per-project cookie), `ValeVision3D__Api__ClientLinks__.py` 1.1.0, Theia's API (Core 1.1.0, ShareLinks
1.1.0, Videos 1.2.0), `Server__DeveloperTools/ValeDev__LocalServer__.py` 1.2.0 (the same rule on the PC).

**Tested** (sandbox VALE_ROOT, synthetic accounts, tiny ffmpeg MP4s; no server data): 24 generator checks in
memory; 60 HTTP checks through the local server; 64 through nginx 1.24.0 for Windows running the generated body
(paths and ports moved to this PC); `engine nginx-test` on the server: syntax ok (auth_request present), body
hash `7bc76aff4b54`. Not applied.

## Version 0.13.0, 28-Oct-2026: Insights (Tab 05), and ValeVision 3D's Client Links

**Asked by Adam:** "ensure there is robust support for actions reporting so we can see if clients / external users
are exporting images, changing camera angle in the menu and using anything else etc so over time I can gain rich
analytics". Chosen in prompts: menu actions plus a visit summary, an Insights view in tab 05, ValeVision 3D and
Theia, push when done.

**Insights, tab 05's fourth view** (beside Activity ledger, Generated links, People and devices):
- **Headline tiles:** client visits (devices, link opens), time clients spent exploring (and how much of it active),
  images exported, scenes viewed, the client tour (finished of started, left early), video watched.
- **What people use:** every action as a bar split clients / staff, most used first (21 kinds: apps and models
  opened, scenes, image exports, the lens, perspective correction, layers, full screen, Reset View, walk / orbit /
  fly, drawing views, menus, settings, Help, the tour, videos played and watched to the end, links copied, downloads).
- **Activity day by day** (week by week past 92 days): one axis, clients at the foot, staff above.
- **Client links:** each link used in the period, newest first: opens, visitors, time exploring, images, scenes, the
  tour, video watched, last used. **Projects clients opened:** the same per project, the most explored first.
- **Most used:** image sizes and ratios, camera lenses, scenes, model layers, menus, videos (watch time).
- The period, app, account type, search and Hide my actions filters apply (not the action filter, the ledger's).
  Point at any bar, tile or row for its numbers; click a row for its events in the ledger.
- **Colours:** clients `#2a78d6`, staff `#eb6834` (the reference data palette's first two, run through its
  validator: colour-blind separation 24.7, target 8; contrast at least 3:1 on white). Bars carry the colour; numbers
  and names stay in the text colours; segments sit 2 px apart, only a bar's far end rounded.
- **New action kinds** in the ledger and its filter: Exported (image exports), Changed (camera, layers, full screen,
  Reset View, settings), Guided (Help, the tour), Visit (visit summaries); `menu.open` is Opened, `video.watch` Video.

**ValeVision 3D's client links** (its v2.77.0) join Theia's in Generated links: the engine's
`Na__Activity__ShareLinks` reads both registers (`NA__ACTIVITY__LINK_FILES`); a link's panel gives its own address
(`/valevision/` or `/theia/`) and what its visitors did (time exploring, images, scenes, the tour, video watched).
Links made since the last Collect show from the ledger.

**Where the events come from** (live 28-Oct-2026): `ValeShared__Activity__.py` 1.2.0 (14 new client actions; 300
reports per address per 10 minutes), ValeVision 3D's `Na__AppUtils__ActivityLog__.js` 1.2.0 and the client tour,
`ValeShared__ActivityLog__.js` 1.2.0 (`video.watch`). See ValeVision 3D's DEVLOG v2.78.0.

**Changes:** `Ui__Activity__.js` (Insights, kinds, links), `VirtualServerManager__App__.html` (the view, four action
filters, the Insights page and its tip), the stylesheet (Insights region, two colour tokens), the engine 0.13.0
(`Na__Activity__ShareLinks`, the CLI's link count), `NA__SERVER__VERSION`, `Vsm.PageVersion` and the service worker
cache 0.13.0. Restarted on this PC (0.13.0).

**Tested:** the Insights view in jsdom with this page's real code and a synthetic ledger (a client on a ValeVision 3D
link, a Theia viewer, staff, Adam): 21 checks (the tiles, split bars, a layer counted once shown and hidden, the day
chart, links and projects, video minutes, no NaN, the counts, Hide my actions, External only, the hover tip, a row
click opening the ledger filtered, the 3D link's address and engagement). The payload loads (657 events, 7 days).

## Version 0.12.0, 13-Oct-2026: Hide My Actions (Tab 05)

**Asked by Adam:** "Add a toggle so I can filter myself out, seeing everyone and everything else
apart from my own actions" (User Activity tab 05), beside *Group repeats*.

- **Hide my actions** checkbox, remembered on this PC (`Vsm__ActivityHideMe`). "Me" is
  `USR00000001` unless localStorage `Vsm__ActivityMe` says otherwise; the tooltip names the person
  and how many of their browsers are known.
- **What counts as mine:** every event signed in as me, and every external event whose device id
  has been seen signed in as me: my own tests of client links in my own browsers.
  `Vsm__LearnMyDevices` adds them on each load and keeps them (`Vsm__ActivityMyDevices`, newest 200),
  so the *Today* period still knows a browser I signed in on last week.
- **Not by IP.** On 13-Oct the ledger's 440 events had Anna Lacey signing in from the office IP 46
  times, and 20 external events from that IP on no browser of mine (a client link opened in another
  profile or a private window, or Anna): they stay visible.
- **Views:** the ledger and *People and devices* leave mine out; the counts end "· N of yours
  hidden". *Generated links* keeps the links I made and my copies, but leaves my opens and plays
  out of the opens, visitors and last open. The side panel's period summary is unfiltered, as before.
- Page only: `NA__SERVER__VERSION`, `Vsm.PageVersion` and the service worker cache move to 0.12.0.

## Version 0.11.0, 08-Oct-2026: A Year Live, Then Archived; ValeVision 3D and Gallery in Detail

**Asked by Adam:** "keep the data for 1 year and then zip files per month year them with the correct
ServerLogs__2026__Archived__.zip; if required I should have the ability to audit older months and the
files will be copied to a new logs cache unzipped and loaded" (one zip per year, chosen when asked),
and log the actions people take in ValeVision 3D and ValeVision Gallery (two separate apps), with the
Gallery's stats tools.

**Live first (10:42 UTC):** Adam's Theia link test was not logged. His 10:41 push of `server-api` had
put the new code on the server, but a push never restarts an API, so the old code answered
`api/activity` with 404. The three services were restarted (server-changelog.md).

**The archive:**
- `ValeShared__Activity__` 1.1.0, on the server: the first line of each new day runs
  `Na__Activity__Archive`. Each month whose days are all more than 365 days old is added to
  `00__Archive/ServerLogs__<yyyy>__Archived__.zip` as a folder named for the month. The zip is
  written as a copy (`.w.tmp`), read back byte for byte and put in place; only then are the month's
  day files removed. One worker at a time (`.ValeActivity__Archive.lock`); a damaged zip is left
  alone and nothing is archived; a clash keeps both copies (`__part2`).
- Engine 0.11.0: agent mode `activity` also sends changed year zips and the server's whole listing;
  `Na__Activity__Fetch` brings them, then `Na__Activity__Tidy` removes this PC's day files that the
  server no longer has, only when the PC's zip holds the same bytes. `Na__Activity__Payload(month=)`
  loads one month, an archived one unzipped first into `BackupRoot/ServerLogs__AuditCache/<yyyy-mm>/`
  (`Na__Activity__Unzip`); every payload lists the months and zips. CLI `activity --month`.
- Tab 05: the period list names every month ("Months", "Archived months (unzipped to audit)"); the
  side panel says which zip a month came from and lists the archives and the audit cache. Links show
  Theia's own all-time view counter beside the ledger's opens.

**ValeVision 3D and ValeVision Gallery:**
- ValeVision 3D: `03__AppUtils/Na__AppUtils__ActivityLog__.js` listens to the app's own events
  (`na-app-scene-ready`, `na-layouteditor-mode-changed`, `na-drawing-view-changed`,
  `na-pm-scene-activated`, `na-navigation-mode-changed`): model loaded with its load time, the Layout
  Editor or the client drawings, floor plan and elevations, scenes viewed, walk / orbit / fly.
  Start-up choices are left out until the person has touched or pressed a key. One-line hooks: a
  drawing or the specification opened in the web viewer, sheet PDFs (jsPDF), the specification
  printed, a cross section placed, the measure tool, a Video Studio preview, the project link email.
- ValeVision Gallery: one effect on the app's view (the Project Editor, the 3D Production KPI report),
  the KPI report email, a project opened in the editor, the images ZIP, Open in ValeVision 3D,
  searches (1.5 s after typing stops), the gallery mode.
- The server allows the new actions; the shared script 1.1.0 lets an app's own report replace the
  automatic download report (within 3 s either side). Tab 05's action filter has *Tools, reports,
  prints*.

**Tested in sandboxes:** archive on the server 12 checks (due months, one zip per year, a folder per
month, byte for byte, the rest kept, the next month into the same zip, a clash, a damaged zip, run by
the first line of a day); end to end 15 (fetch the zips, tidy, months, audit an archived month from
the cache, a live month, compare in sync); the earlier suites again (APIs 32, engine 13); tab 05 41
(with the months); the browser script 16; ValeVision 3D's listener and the download hand-over 7; the
11 new actions accepted by the server.

## Version 0.10.0, 08-Oct-2026: Tab 05, User Activity (Who Did What, and Who Opened Our Links)

**Asked by Adam:** "a user logging tab that shows a ledger of interactions users of the app are making
and also tracks links that are generated and who might be viewing and logging their IP", with
External for people outside the business opening generated links, filters and search like the other
tabs, and the other tabs' design borrowed rather than new styles.

**The ledger (on the server, written by the apps):**
- `Server__Api/Api__Shared/ValeShared__Activity__.py` 1.0.0: `Na__Activity__Record(app, action, text,
  project, target, link, detail, ok)` appends one JSON line to
  `$VALE_ROOT/Server__UserAccountData/UserData__ActivityLedger/ValeActivity__Ledger__<UTC day>__.jsonl`
  (0660, one `os.write` under `fcntl.flock`: two workers in each of three services). Never fails the
  request. Who comes from the session cookie (a snapshot: code, name, level, role, department);
  where from `CF-Connecting-IP`, `CF-IPCountry`, the User-Agent and the `vale_device` cookie.
  `VALE_DEV=1` writes to a temp folder, never the mirror, so local tests never look like newer user
  data to Collect.
- `POST /api/activity` (`Na__Activity__Blueprint`, mounted by all three APIs) takes what only the
  browser sees, from a fixed list of apps and actions, trimmed, 120 per address per 10 minutes.
- Shared sign-in (`ValeShared__Accounts__` 1.2.0): sign-in, refused sign-in, sign-out, password.
- ValeVision Gallery API 1.2.0: saves (which fields), show / hide.
- ValeVision 3D API 1.1.0: `ValeVision3D__Api__Activity__.py`, one before / after-request hook (no
  route edited). Record saves are read before and after, and each changed key is named, items with
  an `__Id` compared by id: "Saved video paths (created Garden walk)". Unchanged saves are skipped;
  asset uploads, the published prune and the sheet-picture reconcile are quiet on purpose.
- ValeVision Theia API 1.1.0: client links made, opened (`view=1`: one per browser session), dead
  links tried, switched off; publish, edit, order, sync (real changes only), remove, poster.
- `AppAssets__CommonApplicationAssets/Shared__ActivityLog/ValeShared__ActivityLog__.js` 1.0.0, in the
  `<head>` of ValeVision Gallery, ValeVision 3D, ValeVision Theia and both ValeVision Help pages (Help
  reports through the Gallery API). It sets the device id cookie at once, then reports the app opened
  (installed or tab), back after 30 minutes, project changes (pushState / replaceState / back), links
  to the site copied (`navigator.clipboard.writeText` and copy events), videos played with sound
  (once per video per page) and download clicks, with no change to the apps' own code.

**The manager:**
- Engine 0.10.0: agent mode `activity` (read-only, sudo like collect) streams the ledger files whose
  size or time differ from the PC's; `Na__Activity__Fetch` puts them in the mirror with the server's
  size and time (so Compare shows them in sync) and records them in the sync ledger;
  `Na__Activity__Payload` reads the PC's copy for the last N days (20,000 events at most), the users
  (never a hash), the permission levels and Theia's client links from the PC's copies. CLI `activity
  [--fetch] [--days] [--find] [--limit]`.
- Local server 0.10.0: `GET /api/activity?days=` (no connection) and job `activity`.
- Tab 05 (`Ui__Activity__.js`): three views (ledger, generated links, people and devices), period,
  search, app, account type, action, group repeats, the shared column sort, a side panel with the
  period's summary or the selected event / link. Styles: the users table, explorer bar, pills,
  selects, legend and detail panel as they are; the new CSS is only a selected row, a refused mark and
  a "Refused" badge colour.
- `NA__SERVER__VERSION`, `Vsm.PageVersion` and the service worker cache are 0.10.0.

**Tested in sandboxes (the VPS never contacted):**
- APIs, Flask test clients with synthetic users and projects: 32 checks (every sign-in case, the
  client route's allow-list, throttle, foreign paths and bad project ids dropped, Gallery save text,
  ValeVision 3D new video path named and the no-change save skipped, Theia guest open, dead link,
  view counter unchanged, one file per UTC day, nothing written into the mirror).
- Engine with the fake ssh running the real agent: 13 checks (first fetch, identical bytes and times,
  nothing on a second fetch, only today's file after a new line, the period filter, a cut-short line
  skipped, no hashes, the links, Compare in sync, the sync ledger).
- Tab 05's own page code in Node against the sandbox manager on port 8029: 36 checks (the real Fetch
  job, columns, grouping, External and Guest, filters, sort, row details, links opens and visitors,
  people, period). The browser script in a fake browser: 16 checks.
- Not yet seen in a real browser window (the browser pane was not available to the session).

**Not live yet:** nothing was pushed. To go live: push `server-api` and restart
`vale@ValeVisionGallery`, `vale@ValeVision3D` and `vale@ValeVision__TheiaVideoPlayer`; push
`commonassets`, `valevisiongallery`, `valevision3d`, `theia` and `help`; restart this app.

## Version 0.9.0, 07-Oct-2026: Every Source Push Purges the Changed Files in Every Browser

**Asked by Adam** ("update all apps to have an auto cache purge pushed after the server logs a source
push"). Cloudflare gives every script and stylesheet a 4-hour browser cache (`max-age=14400`, its
Browser Cache TTL, over nginx's `no-cache`). So after a push, browsers, and above all an installed app
on an iPad, kept the old files for up to 4 hours: Theia's iPad header stayed clipped after its fix
went live.

**Changes:**
- **The deploy stamp.** After every push and every undo that changes web-served source, the agent
  writes `/srv/vale/ValeApps__DeployStamp__.json` in the same session, and logs `deploy-stamp` to
  sync.log. The file lists the URLs each push changed, newest last (7 days, at most 60 pushes);
  `ValeDeploy__Stamp__Latest` only ever increases. It covers code-lane files only, never `Server__`,
  content or user data. Each file is named by the URL browsers load it from: an app's route from the
  URL routes (sent as `deploy_routes`, e.g. `/theia/...`), otherwise `/<path>` (e.g.
  `/AppAssets__CommonApplicationAssets/...`).
  - Agent: `deploy_note()` / `deploy_note_safe()`, called by `mode_apply` after the journal and
    by `mode_undo`. A failure is logged and never fails the push.
  - Engine: `NA__ENGINE__DEPLOY_STAMP`; `Na__Engine__DeployRoutes()`; `Na__Agent__Head` sends
    both.
  - Sync map: `ValeApps__DeployStamp__.json` is in NeverSync, so it never shows in a compare and is
    never pushed, collected or deleted.
- **The apps read it:** `AppAssets__CommonApplicationAssets/Shared__AppUpdate/ValeShared__AppUpdate__.js`
  1.0.0, in ValeVision 3D, ValeVision Gallery, ValeVision Theia and ValeVision Help.
  - At start-up: if a push changed the app's files, or the shared assets, since this browser last
    looked, it fetches each one again past the cache (`cache: 'reload'`), then reloads once.
  - While open (back on screen after 30 s, back online, every 10 min): it purges at once, then
    reloads if the app says it is safe (`window.ValeAppUpdate__CanReload`; Theia: no video playing,
    no dialog or edit open). Otherwise a bar offers "Reload" or "Later".
  - It does nothing on a first visit, with no stamp, or offline.
- `NA__SERVER__VERSION`, `Vsm.PageVersion` and the service worker cache are 0.9.0. **Restart the
  app** (`Restart__VirtualServerManager__8020__.bat`) so pushes from it write the stamp too. The CLI
  uses the new engine at once.

**Tested in a sandbox** (the fake ssh running the agent on this PC, isolated sync map, routes, state
and ledger; the VPS never contacted), 22 checks:
- a first push writes the stamp at the root: Theia files under `/theia/`, shared assets and the root
  page by path; no `Server__`, `Content__` or excluded (`.md`) files; sync.log has the line;
- a compare after it is clean (the stamp is never a server-only file);
- a second push: a later stamp listing only its one CSS file, and both pushes kept;
- content-only and `Server__`-only pushes leave the stamp alone;
- an undo of a content push leaves it alone, and an undo of the CSS push adds an `undo` entry;
- a damaged stamp file is replaced and the push still succeeds.

The browser side was tested on the dev server with a stamp in the mirror root:
- start-up purge and one reload;
- a push while open reloading Theia by itself, or showing the bar when a video plays;
- no repeat once current;
- another app's push only noted;
- Gallery and 3D still load.

**Live 07-Oct-2026 15:41 UTC:** the first stamp was written by the push that delivered the apps' script
(commonassets, theia, valevision3d, valevisiongallery, help). A compare afterwards was clean.

## Version 0.8.0, 07-Oct-2026: Collect Brings Theia's Videos (Content Made on the Server)

**Asked by Adam.** "Why is the collect save feature of server manager app not collecting the video
files and saving them here" (64135 Holt). ValeVision Theia writes each published video and its
posters into `ValeVision__TheiaVideo/Content__VideoFiles` and `Content__VideoThumbnails` on the
server. `Content__` is the heavy-content lane (PC → server), so Collect skipped them unless *Collect
with content* was ticked. For Holt that tick would also have brought back 64 superseded gallery and
thumbnail images (02-Oct and 06-Oct) left on the server. The two collects at 14:32 and 14:48 moved
7 files each; the two videos (2.07 GB) stayed on the server. They were brought down that afternoon
with a scoped `collect projects --scope ValeProjects__2026/64135__Holt/ValeVision__TheiaVideo
--with-content`.

**Changes:**
- **Sync map:** `ServerMadeContent`, a list of folder-name patterns (or path patterns with `/`),
  first `["ValeVision__TheiaVideo"]`. `_About` explains it.
- **Engine:**
  - `Na__Walk__IsServerMade(rel, rules, is_dir)`: inside such a folder?
  - `Na__Parity__Verdict(..., made)`: for made content, server-only and server-newer are
    `collect`; PC-newer and PC-only still `push`; ties go to the server, as before;
  - Compare lists them in the plan's new `content_collect`, counted in `collect_bytes`;
  - Collect always takes `content_collect`; `--with-content` still adds the other server content;
  - a forced push (`--force-content`) only overwrites `content_server_newer`, so it can never
    overwrite a newer video Theia published;
  - `--prune` refuses a made folder: the PC copy is not the master;
  - the Annotator's `label()` returns `(id, lane, excluded, made)`;
  - the agent is unchanged (it never reads `server_made`).
- **Local server:** `content_collect` joins the plan lists sent to the page (`_count` too); the live
  explorer passes `made` to the verdict.
- **Page:** the card's content row shows "↓N made on the server: collect", which counts towards the
  Collect button; the file lists have "Content made on the server: collect"; the Collect dialog has a
  **Made on the server** column and says Theia's videos and posters come down; the explorer explains
  the file.
- `NA__SERVER__VERSION`, `Vsm.PageVersion` and the service worker cache are 0.8.0.

**Tested in a sandbox** (the fake ssh running the agent on this PC; isolated sync map, state, ledger
and lock; the VPS was never contacted), 36 engine checks:
- compare: a server-only video and a server-newer poster are `content_collect`; a PC-newer poster
  still pushes; an ordinary server-only gallery image stays server-only; no made file is a conflict;
  user data still collects; `collect_bytes` counts the made files; the CLI prints the new list;
- collect without `--with-content`: the video and the newer poster arrive (mtime kept, the older PC
  poster kept in the backup), the PC-newer poster is untouched, the share links arrive, the gallery
  image does not; a second compare has nothing made left;
- `--prune` of a made folder is refused, of the GLB folder still allowed;
- a forced push leaves a republished poster on the server and pushes the PC-newer one;
- `--with-content` still brings the gallery image;
- verdict and label unit checks.

Then the page, on a sandboxed copy on port 8021: the card read "1 server only · ↓2 made on the
server: collect · collect 9 B"; the Collect dialog showed 2 under Made on the server and offered the
heavy-content tick for the 1 other file; Collect now brought the 2 and left the other; the live
explorer marked a new server video `collect` and the gallery image `server-only`. The only console
error was the service worker registration in the embedded browser (the file serves 200 on 8020 and
8021).

Then the real server (one session): Holt compares with its 6 Theia files unchanged, nothing to
collect, and the 64 old gallery images still server-only.

## Version 0.7.0, 07-Oct-2026: Delete Files From the Server, With a Confirm Modal

**Asked by Adam.** "Make it so in the server manager app I can delete files; add a confirm modal
for safety." The trigger was Holt's `Content__3dModel__GlbFiles`, which held 21 `Washington__…`
GLBs left behind on the server (server only). Content is additive, so nothing ever removed them.

**Changes:**
- **Tab 01, tick boxes:**
  - every row has one, in its own column, before the tree indent;
  - a folder's box ticks every deletable file inside it that the search and filters show. Search
    `Washington` and tick the folder, and only the Washington files are ticked; the box shows
    part-ticked when only some are;
  - Shift ticks a range of files;
  - ticked rows are tinted red, and the toolbar shows "N ticked · size", **Delete from server…**
    and **Clear**;
  - the detail panel has **Delete this file / N files inside from the server…** for the selected
    row.
- **Cannot be ticked** (box disabled, the reason on hover): files the server does not have,
  unmapped files, files the mapping leaves out of sync (secrets such as `*.env`, docs, scripts),
  and the users register (users are never deleted: untick Active).
- **The confirm modal:**
  - lists every file with its lane, status, size and modified time, and gives the count, total
    size and mappings;
  - **user data or project records** need an extra tick ("I have checked they can go"); without
    it the button only says so;
  - files also on this PC can be moved to `90__ServerBackups\deleted__<time>\` with one tick. The
    modal says how many a push would otherwise send back;
  - it says how to undo.
- **Engine:**
  - agent mode `delete`: named files only, each checked against the size and time the explorer
    showed. Any difference refuses the whole job, as does a refused file (the register, a file
    left out of sync, a symlink, an unsafe path);
  - each file is copied to `/srv/vale-sync/backups/<stamp>/` and the job is journaled like a push
    (`kind: delete`, `after: null`), so **Undo last push** on that mapping restores them, and
    refuses if one was re-created meanwhile;
  - folders are kept, even when emptied (an app may expect its bucket folder);
  - a stop part way (a permission error) journals what was done and says so;
  - the sync ledger drops the deleted files;
  - `AllowDeletes` is not consulted: it governs Push's automatic code deletes, not a delete
    Adam names;
  - at most 5,000 files a job;
  - the journal trimming is now `trim_journals()`, shared by push and delete.
- **CLI:** `delete ID REL [REL ...] [--yes] [--pc]`. It looks first (one session) and lists what
  it found; `--yes` deletes those exact files (a second session); a path that is missing or left
  out of sync stops it.
- **Local server:** job `delete` (`POST /api/op/delete {files: {id: {root path: [size, mtime]}}, pc}`);
  it clears that mapping's compared plan and sets its last action to "deleted N file(s)".
- `NA__SERVER__VERSION`, `Vsm.PageVersion` and the service worker cache are 0.7.0.

**Tested in a sandbox** (a fake ssh that runs the agent on this PC, a sandbox server and PC
mirror, isolated state, ledger and lock; the VPS was never contacted), 29 engine checks:
- delete, backup, journal, log line, PC copy moved, the other files and the folder untouched;
- undo restores size and time;
- refused with nothing deleted: a changed file, the register, a secret in a mixed batch, `..`,
  a path outside its mapping, an unknown mapping, an empty job;
- user data deletes and comes back;
- a stop part way is journaled and undone;
- the ledger entry goes;
- journals and their backups are trimmed to `KeepBackups`;
- push still works after the refactor;
- the CLI: the dry run, a missing path stopping it, `--yes`.

Then the page, on a sandboxed copy of the manager on port 8021:
- ticking the folder under a `Washington` search ticked only the two Washington files;
- the folder showed part-ticked once the search was cleared;
- the modal listed both, with the PC-copy option;
- confirming deleted them, moved the PC copy, and the last action read "deleted 2 file(s)";
- user data stayed put without the extra tick;
- the register's and the secret's boxes were disabled;
- no console errors.

## Version 0.6.2, 07-Oct-2026: `--prune` Keeps One Project's GLB Folder an Exact Copy

**Asked by Adam.** Resyncing GLB models from SketchUp never purged the previous ones on the
server, so duplicate models and models of deleted SketchUp tags piled up. After each sync the
GLB folder must hold only that sync's GLBs, plus `00__Archive/` with one zip of the previous set.

**Why the engine had to change:** content is additive by design (Push never deletes it), so
a file the PC library drops stays on the server for ever.

**Changes (engine only; the app's behaviour is unchanged):**
- `compare` / `push` take `--prune <folder>` (repeatable) beside `--scope`:
  - the folder must be inside the scope and in the content lane (a `Content__*` folder);
  - its server-only files go to a new plan list, `content_prune` (printed `x`, "server only:
    deleted (--prune)"), instead of `content_server_only`;
  - a push deletes them like code deletes: each is backed up to
    `/srv/vale-sync/backups/<stamp>/` first, journaled as `deleted`, so `undo projects`
    puts them back. The conflict check covers them too;
  - the agent refuses a prune path that is not inside a named folder or not in the content
    lane, whatever the plan says.
- **Refused:** `--prune` without `--scope`, a folder outside the scope or not in the content
  lane, and a folder that is empty or missing on the PC (that would empty the server copy).
- `--report-file` carries `prune` and the `content_prune` counts and files.
- This is the **only** way content is ever deleted. `AllowDeletes` still governs code deletes
  only, and the app never passes `--prune`.
- Caller: the SketchUp ValeVision Cloud Sync plugin (0.5.1), which runs
  `push projects --scope ValeProjects__<yyyy>/<id> --prune ValeProjects__<yyyy>/<id>/ValeVision3D/Content__3dModel__GlbFiles --yes`
  after publishing a GLB sync.
- `NA__SERVER__VERSION`, `Vsm.PageVersion` and the PWA cache name are 0.6.2.

**Tested in a sandbox** (fake ssh running the agent against a folder, an isolated state folder
and ledger, a copied sync map; the plugin's publisher driving the engine end to end), 38 checks:
- **Run 1:** stale GLBs and an older archive on the server are pruned, and backed up. The
  server's GLB folder equals the PC's, zip included, byte for byte. Another project's
  server-only GLB and the user data are untouched.
- **Run 2:** an unchanged set prunes nothing.
- **Run 3:** a dropped model is pruned.
- **Undo:** `undo projects` restores it.
- **Refused with no session:** no scope, the scope itself, a shared or user-data folder, outside
  the scope, `..`, an empty PC folder.
- **The agent alone** refuses crafted plans that prune a record, another project's GLB or a
  user-data file.
- **After 0.7.0:** run again on the merged engine (0.7.0's `trim_journals` / `mode_delete`), and
  still 38 / 38.

## Version 0.6.1, 07-Oct-2026: Adding an App Route Picks a Real App; Clear Route Errors

**Asked by Adam.** "+ App route" made a row pointing at `AppAssets__CommonApplicationAssets` with an
empty path, and Save answered "app99263: the path is empty". Then: route the new
`Vale__ValeVision__TheiaVideoPlayer` at `/theia/` with API port 8005, and follow the rename of
`Vale__Help` to `Vale__ValeVision__Help`.

**Changes:**
- **+ App route:**
  - re-reads the mirror's folders first, so a folder made a moment ago is offered;
  - picks the first `Vale__` app folder without a route, never `AppAssets__` or the project
    library;
  - suggests the path from the folder name (`Vale__ValeVision__TheiaVideoPlayer` →
    `theia-video-player`), so Save is never blocked by a blank path;
  - takes the lowest free API port;
  - puts the cursor in the path, selected, ready to type over.
- **Route errors name the route as people see it:** `/help/: …`, or "The new app route to
  Vale__X: type its short path (lowercase, e.g. theia) or remove the row". Never the internal Id.
  A clash reads "two routes use this path".
- **Routes and mappings:**
  - `/theia/` → `Vale__ValeVision__TheiaVideoPlayer`, port 8005, API proxy off until the app has an
    API; new sync mapping `theia`;
  - `/help/` and the `help` mapping → `Vale__ValeVision__Help`.

  Saved, not applied: Test, then Apply in tab 03.

## Version 0.6.0, 06-Oct-2026: One-Project Syncs (`--scope`) for the SketchUp Cloud Sync

**Asked by Adam.** The SketchUp ValeVision Cloud Sync plugin drops Cloudflare R2. It should
collect its exports into the Project Library locally, check them, then run "a version of the
sync script from Vale Virtual Server, just for the ValeVision project being pushed".

**Changes (engine only; the app's behaviour is unchanged):**
- `Na__Engine__Compare(cfg, ids, deep, scope="")`: `scope` is one folder inside the single
  chosen mapping, e.g. `projects` + `ValeProjects__2026/64135__Washington`.
  - Both scans are filtered to it, so the plan, and so the push or collect built from it,
    holds only that folder's files.
  - The server agent is unchanged.
  - Paths stay relative to the mapping: `undo projects`, the journal and the ledger work as
    for any push of `projects`.
  - Refused: `..` or absolute scopes, scopes with two mappings, a files-only mapping.
  - The plan carries `scope`.
- CLI:
  - `compare` / `push` / `collect` take `--scope` and `--report-file <json>`;
  - the report holds the plan counts, the file lists (500 a list at most), the result and
    any error, gateway refusals included;
  - the printed plan names the scope.
- `NA__SERVER__VERSION` and `Vsm.PageVersion` are 0.6.0.

**Tested in a sandbox** (fake ssh that runs the agent locally, a copied sync map, an isolated
state folder and ledger), 19 checks:
- a scoped compare lists only that project's files;
- a scoped collect brings that project's newer record and user data, and leaves the other
  project's PC files alone;
- a scoped push sends that project's GLB, and **not** the other project's newer record or
  new image;
- the ledger is keyed by the full server path;
- a second push has nothing to do (no session);
- `undo projects` reverses the scoped push;
- the refusals above;
- an unscoped compare still sees both projects.

The plugin's own end-to-end sandbox (30 checks, through this engine) is in its DEVLOG.

## Version 0.5.0, 06-Oct-2026: Reset and Sign Out on the Server; Pushes Keep Users' Passwords

**Asked by Adam.** Sign-ins used to last a month. Keep devices signed in for good, and let him sign
people out or reset a forgotten password from tab 04: a button and an "are you sure" dialog. He
must never be able to see anyone's password. Then: line the Reset buttons up on the right.

**Changes:**
- **Tab 04:**
  - **Reset** (Password column, now flush right so the buttons line up) and **Sign out** (new
    Sessions column) open a dialog: "Are you sure you want to reset Steve Burkin's password?" (it
    names the temporary password), or "...sign Steve Burkin out everywhere?". Confirming runs a job
    on the server at once. The toast reports the result.
  - The old "Reset, then Save, then push" is gone.
  - Sessions shows the last forced sign-out. Reloading keeps unsaved edits but refreshes the
    password and sign-out fields.
- **Engine:**
  - `Na__Users__ServerAction(cfg, code, "reset" | "signout")`: the hash is made on the PC. Agent
    mode `users` changes only that person's password and `ValeUser__Session__SignedOutDate` in the
    live register, under the sign-in API's lock file (`.UserAccountData__Register.lock`), and
    keeps the old register in `/srv/vale-sync/users/`. The PC copy then takes the server's file
    exactly, with its time ("in step"), or merges the server's fields into unpushed edits
    ("merged").
  - **Pushes of the register merge:** the agent keeps the server's password and sign-out fields
    (`kept_server` in the result), except a temporary password the PC re-made for a new first name.
    Before this, pushing an older PC copy silently put back passwords people had changed on the
    server.
  - CLI: `user-reset USR… --yes`, `user-signout USR… --yes`.
  - `Na__Users__Commit(cfg, users)` no longer takes `resets`. New records carry the sign-out field.
- **Local server:** jobs `/api/op/user-reset` and `/api/op/user-signout` (`{code}`), serialised
  with saves.
- **Sign-in (`Server__Api/Api__Shared`, 1.1.0; push `server-api` and restart the APIs):**
  - no server-side age limit;
  - the cookie asks for 400 days (Chrome's ceiling) and `/api/accounts/me` renews it on every
    visit;
  - the sign-out stamp is in the session fingerprint. It is empty for most users, so sessions
    issued before 1.1.0 stay valid;
  - password changes write the register 0660.
- **Login card** (`ValeShared__UserLogin__.js` 1.1.1; push `commonassets`): "You stay signed in on
  this device until you sign out."

**Tested in a sandbox** (synthetic users, fake ssh that runs the agent locally, the real Flask
blueprint), 43 checks:
- Sessions: a 400-day cookie; `/me` renews it; a session issued 100 days ago is still accepted.
- Sign out: ends that person's device sessions and nobody else's; their password still works. The
  PC copy ends byte-identical to the server's, with its time, and Compare shows nothing to move.
- Reset: ends every session, the old password fails, and the temporary password signs in and must
  be changed.
- Push merge: a PC edit and a rename reach the server; Bob's own password set on the server
  survives; a forced sign-out survives; the note stays the last field; collect then brings the
  merged copy back.
- Unpushed PC edits survive an action (merged).
- Refused: a user not on the server yet, an unknown action, an unknown code.
- No hash in the action result or the tab 04 payload.

**In the browser (sandbox manager on 8021, 1900 px wide):**
- all five Reset buttons end at the same x;
- both dialogs read as above;
- Reset turned Bob's row to `Vale1982Bob temporary` with a sign-out time;
- Sign out showed "Alice Tester is signed out on every device";
- resetting an unpushed user showed "USR00000005 is not on the server yet: push useraccounts
  first".

## Engine Fix (No UI Change), 06-Oct-2026: The X-Accel Location Wins Over the Deny Rules

**Found at the ValeVision 3D go-live.** The internal location was `location ~ ^/_internal/(.+)$`, a
regex placed after the `UserData` deny regex. nginx tries regexes in order, so every private file
an API streamed (X-Accel-Redirect) matched the deny rule first and came back 404. The PC dev
server doesn't apply the deny rules to internal redirects, so local tests passed.

**Change:** `location ^~ /_internal/ { internal; alias /srv/vale/; }`. The `^~` prefix stops the
regex search, so the deny rules never see it, and `internal` keeps it unreachable from outside.
Applied 15:57 UTC, hash `6be3e167b035`.

## Engine Fix (No UI Change), 06-Oct-2026: nginx File Types for .mjs and Friends

**Found by Adam:** the Gallery → ValeVision 3D click-through failed. nginx 1.24's `mime.types`
has no `mjs`, so `clipper2-js.mjs` came back as `application/octet-stream`, and browsers refuse
to run a module served that way.

**Change:** the generated site body now has `include /etc/nginx/mime.types;` followed by
`types { application/javascript mjs; application/manifest+json webmanifest; model/gltf-binary glb;
model/gltf+json gltf; }`. A `types` block replaces the inherited table, so the full table comes first.
Applied 14:28 UTC, hash `8c7a7ce339c7`.

## Engine Fix (No UI Change), 06-Oct-2026: Server Agent Umask 002

**Found while pushing the users register.** The server agent unpacks with tar `filter="data"`,
which strips group-write: the register arrived as 640 instead of the planned 660. The APIs (user
`valeapp`, group `vale`) save by writing a temporary file and renaming it, so they need a
group-writable **folder**, not file. Every folder in the library and `Server__UserAccountData` was
already 2775 group `vale`, so nothing was broken.

**Change:** the agent now sets `os.umask(0o002)` at start, so any folder a push, seed or collect
creates on the server is 775 and inherits group `vale` from its setgid parent. File modes are
unchanged.

## Version 0.4.5, 06-Oct-2026: Route Card Actions, Remove Confirmation, Action Icons

**Asked by Adam.** Place the Open button better, confirm before deleting, and use SVG icons for
the simple actions.

**Changes:**
- **Icons** in `01__AppAssets/Icons/` (Lucide shapes, ISC licence): `Delete__Trash`, `Open__Website`
  (globe), `Add__Plus`, `ShortLink__Chain`. They are drawn as CSS masks (`.Vsm__Ico.is-*`), so they
  take the button's text colour.
- **Route cards:** Open (globe) now sits beside Remove (trash) at the right of each card's top line,
  out of the example row; its tooltip shows the full URL. Remove turns red on hover.
- **Remove asks first:** a dialog shows the public URL and where it goes, explains that nothing
  changes until Save and Apply (and that Revert undoes it), with Cancel / Remove.
- The toolbar's App route and Short link buttons use the plus and chain icons.

**Tested on the real manager:** Cancel keeps all 5 routes and the page stays "Live on nginx";
Remove takes the list to 4 and marks it unsaved; Revert brings back 5, still live. Icons load
(200, image/svg+xml) at 14 × 14 px.

## Version 0.4.4, 06-Oct-2026: Created and Last Synced Columns; Routes in Port Order

**Asked by Adam.** Add a latest sync time column and a date created column to the explorer, and make
the table fill its card. List the URL routes in port order (8001 first), moving when a port changes.

**Changes:**
- **Explorer columns:** Name / Status / Size / **Created** / Modified / **Last synced**, all sortable.
  - *Created* is the PC copy's creation time (Windows keeps it). Server-only items show blank:
    Linux Python 3.12 does not expose a creation time.
  - *Last synced* is when the manager last pushed (↑) or collected (↓) the file. A folder shows
    the latest file inside it. The detail panel shows both.
  - The Name column stretches (`minmax(max-content, 1fr)`), so the rows fill the card.
- **Sync ledger** `01__AppData/VirtualServerManager__SyncLedger__.json`: written by the engine after
  every successful push (added, replaced; deleted entries are dropped) and collect, so the CLI
  records it too. Keyed by server-root path: `{path: [epoch, "push" | "collect"]}`. It starts empty:
  files pushed before 0.4.4 show no time until their next push or collect.
- **URL configurator:** app routes are listed by API port, then the short links. Changing a port moves
  its card when you leave the field. Display only: the routes file and the generated nginx keep
  their order, so a reorder never makes the routes look "not live".

**Tested on the real manager (1700 wide):** header and rows 888 px in an 888 px card; a test ledger
showed `index.html` pushed and a folder rolling up a collected file, both sorted; the gallery route
(8001) listed first, and moved to the end when its port was set to 8009 (reverted, never saved).

## Version 0.4.3, 06-Oct-2026: Content-Sized, Centred Tabs; One Sort System

**Asked by Adam.** The tables were far larger than their content: the explorer was a full-screen
box with three short rows. Tabs should be only as wide as they need to be and grow with their rows,
except the users table. They should be centred. Every table should sort the same way.

**Changes:**
- **Layout:**
  - each tab is one centred column, as wide as its widest part, so the toolbar spans the content
    below it;
  - tab 04 keeps the full width (`.Vsm__Panel.is-wide`);
  - the bodies of tabs 01 to 03, and the tab 02 cards, are sized by `max-content`;
  - long file lists scroll inside their card instead of widening it;
  - no minimum heights: tables grow with their rows up to the screen height, then scroll.
- **Explorer:**
  - rows became subgrid rows, so Name / Status / Size / Modified are real columns sized to their
    widest entry;
  - on screens 1300px and wider the tree is at least 860px wide, so opening a folder does not
    re-centre the page.
- **Text boxes** (route paths, notes, server paths, user names and emails) use
  `field-sizing: content` in Edge and Chrome, so nothing is truncated.
- **One sort system** in `Ui__Core__`:
  - `SortState` / `SortToggle` (remembered per table), `SortHead` (header attributes),
    `SortValue` (numbers, sizes such as "1.2 MB", dates such as "06-Oct-2026", text) and
    `SortCompare` (blanks last in both directions);
  - one header style, `.Vsm__SortTh` with ↕ / ▲ / ▼;
  - used by the explorer (folders stay above files; Status sorts most urgent first), the users
    table, and every `.Vsm__Table` in a dialog (push, collect, nginx apply, server status). The
    server status lane table gained a header row, and now lists the project-data lane too.

**Also (06-Oct, later):**
- The activity panel heading is now just "Server connections". The UI never names the assistant;
  the shared connection log and lock are unchanged.
- New mapping `commonassets` (`AppAssets__CommonApplicationAssets`, web, code lane). It leaves out
  `NOTUSED__*`, `*.graphite`, `RawIcons__DoNotUse/` and `01__MockUps/`; `.psd` and `.zip` are left
  out by the web rules.

**Tested at 2000 × 1100 on the real manager:**
- explorer 860 × 305 (was about 1640 × 870);
- matrix cards 901 wide; route cards 1124 wide;
- tabs 01 to 03 centred (equal margins, toolbar aligned with the content), tab 04 full width;
- a long email now fits its box;
- sorting in the explorer (every column), the users table and a dialog table: sizes by unit,
  numbers by value, blanks last.

## Version 0.4.2, 06-Oct-2026: Departments, Technical Managers

**Asked by Adam:** add the technical managers (Nick as Management, at number 5), and a department
for everyone.

**Changes:**
- **New field `ValeUser__Employee__Department`** (stored after the email). Its options are the
  register's new `DepartmentOptions`: Sales, Concept, Technical, Production, Directors, IT and 3D
  Visualisation.
  - The value must come from that list, or be blank.
  - Older records without it load as blank.
  - In tab 04, Department is a select column (sortable and searchable), and `engine users` prints it.
- **Register** (renumbered a second time, still before any push or use):
  - Nick Ferguson is `USR00000005`, and everyone from the old 05 moved up one.
  - Richard Bainborrow, Craig Mitchell and Stephen Eastman are 29 to 31 (Technical Manager,
    Employee).
- **Departments:**
  - Sales: the designers, Valerie Fedorson and Alicia Harman;
  - Concept: the concept artists;
  - Technical: the technical managers and the office administrators;
  - Production: Ollie Brendon;
  - Directors: the directors;
  - IT: Shane;
  - 3D Visualisation: Adam.

  George Lucas (Marketing) is left blank, with a note: Marketing is not in the list.

  31 users in all. Every temporary password was checked against Werkzeug.

**Tested:**
- in a sandbox copy: saving with a department change and a new user (no department key) works, the
  field order is right, and an unknown department is refused;
- on the real manager (no save): the column, its options and sorting.

## Version 0.4.1, 06-Oct-2026: Sortable Users Table, 27 Users

**Asked by Adam:** sortable columns in tab 04, codes renumbered, and the rest of the office added.

**Changes:**
- **Sorting.** Click a column header to sort ascending, again for descending (▲ / ▼):
  - Permission sorts by rank, and Created by date;
  - blanks sort last both ways;
  - the choice is remembered on this PC;
  - only the display is sorted. The engine now always saves the register in code order.
- **Register:**
  - **Renumbered once:** James Watchorn is `USR00000003` and Jamie Taylor `USR00000004`, then the
    directors, then everyone else in their previous order, then the new people in Adam's order.
    This was safe only because nothing had been pushed and no config or content carried a code.
    From now on, codes are permanent.
  - **New roles:** Manager and Marketing.
  - **New users:**
    - directors Jamie Taylor, Simon Morton and Lisa Morton (Management);
    - George Lucas (Marketing);
    - managers Ollie Brendon and Valerie Fedorson (Management);
    - administrators Angela Spong, Laura Watchorn, Evie English, Grace Frisby and Alicia Harman
      (Employee).

    27 users in all. Every temporary password was checked against Werkzeug.

**Tested on the real manager (sorting only, nothing saved):** every column both ways, blanks last,
rows still tied to the right person, and the restart into 0.4.1 through the endpoint.

## Version 0.4.0, 06-Oct-2026: User Accounts, Server__ Hidden, Restart Flag

**Why.** The apps are moving to the server, and user-generated content and per-app user configs need
one register of people to hang off. Adam asked for:
- a user accounts JSON in his naming style;
- the designers and concept artists from the legacy Gallery and the ValeVision 3D email tool;
- a permanent `USR` + 8-digit code per person (`USR00000001` = Adam);
- roles and five permission levels;
- an active flag;
- a temporary password built from the first name (the rule is kept only in the git-ignored
  register).

He also wanted `--restart` so code changes are picked up without hunting for the old process.

**Changes:**
- **Register:** `Vale__VirtualServer\Server__UserAccountData\UserAccountData__ValeUsers__Register__.json`.
  - Header keys `UserAccountData__ValeUsers__*`: roles, permission levels, temporary-password rule,
    last issued code. Records use `ValeUser__*` fields.
  - Written by the engine in Adam's aligned JSON style.
  - Passwords are stored only as Werkzeug-compatible `pbkdf2:sha256` hashes, verified with
    `werkzeug.security.check_password_hash`, plus `IsTemporary` / `SetDate`.
- **Per-app user configs:**
  `Server__UserAccountData\UserData__UserAppConfigs\<App>\UserConfig__<USR code>__<App>__.json`.
  Folders were created for ValeVision3D, ValeVisionGallery, ValeSpec and LanternDesigner. They are in
  the user-data lane.
- **Engine `Na__Users__*`:**
  - Load, Validate, Save (atomic; the last 30 previous copies are kept in
    `90__ServerBackups\UserAccounts__History`);
  - Commit issues codes, dates and hashes, never deletes users, and re-hashes on reset or when a
    temporary user is renamed;
  - AppConfigs and Payload (no hashes);
  - the `users` CLI command.
- **Tab 04 User accounts** (`Ui__Users__.js`): an editable table, Reset, search, the inactive
  filter, permission levels, file paths and server state. It uses the tab 03 pattern: no rebuild
  while typing, Save always resolves, Enter saves.
- **nginx:** one `location ^~ /Server__` rule replaces the two named denies, so every `Server__`
  folder is hidden. Apply also checks `/Server__UserAccountData/` returns 404.
- **Push guard:** a private `Server__` folder (anything other than Api and DeveloperTools) is never
  pushed or seeded until the applied nginx record carries that rule. Account files are uploaded
  `0660`.
- **Sync map:** new mapping `useraccounts` (kind server, default lane shared, never deletes,
  `*.example` excluded).
- **ValeCodebase `.gitignore`:** `WebApps/Vale__VirtualServer/Server__UserAccountData/`.
- **Restart:**
  - `-r` / `--r` / `--restart` and `--stop` on the local server, plus `POST /api/shutdown`
    (localhost, header-guarded, refused while busy);
  - an older copy is ended by PID;
  - a new `Restart__VirtualServerManager__8020__.bat`, and `--restart` on the console launcher;
  - the version banner now says whether to reload the page or restart the server.

**Seeded users (16):**
- Adam and Shane: AppAdmin.
- Designers (Employee): Andy Moth, Dan Featherstone, Gary Hood, James Watchorn, Martin Stevens,
  Steve Burkin, Tom Ramsden, and Sharon and Ted (inactive: no surname or email in the address book).
- Concept artists (Employee): Amy Everest, Anna Lacey, Jo Millward, Rachael Ellis, Steph Jameson.
- Each role is the one credited most often in the Gallery projects. Open questions sit in each
  record's Note.

**Tested:**
- **On this PC:** every temporary password verifies with Werkzeug, and the wrong case is rejected.
- **In a sandbox on port 8023:**
  - the page never receives hashes;
  - add user (code `USR00000017` issued, email lower-cased);
  - reset and rename re-hash only those users;
  - errors are listed for a blank name and a duplicate email;
  - remove (new rows only), the filters and revert work;
  - the history copy is written;
  - lanes: the register is shared, configs are user data;
  - the push guard holds before the nginx rule is applied and clears after;
  - restart works three ways: an older copy ended by PID, the new copy shut down cleanly, and a
    foreign program on the port left alone.
- **On the real manager:** `Restart__VirtualServerManager__8020__.bat` brought up 0.4.0.

## Version 0.3.1, 06-Oct-2026: URL Configurator Fixes, One Server Only

**Reported by Adam.** In tab 03, changing `gallery` to `project-gallery` and `lanterndesigner` to
`lantern-designer`: the page looked frozen and Save never resolved.

**Causes found:**
- **The cards did not redraw while typing.** The example URL and API path kept the old path, so the
  edit looked stuck. A blur or change also rebuilt every card, which could swap a field out from
  under the cursor.
- **Save failed silently.** Any reply that was not clean JSON (an older server, a dropped
  connection) rejected the promise with no message, leaving the button doing nothing.
- **The server reported "0.2.0" while running 0.3 code**, so a stale server could not be detected.
- **Two copies on port 8020.** On Windows, Python's `HTTPServer` sets `SO_REUSEADDR`, so a second
  launch (the console .bat while the silent one ran) bound the same port and requests went to
  either copy at random.

**Fixes:**
- Typing updates each card's derived text (example URL, length, Open link, API path, entry check)
  without rebuilding fields. Cards are rebuilt only on load, save, revert, add and remove.
- **Save:** shows "Saving…", is blocked while running, always ends with a toast and the error
  list, and Enter saves.
- **`Vsm.Post` always resolves**, with `{ok:false, error}` for HTTP errors, non-JSON replies and
  network failures. Every caller now reports problems.
- **Versions:** the page carries `Vsm.PageVersion`, and the server reports `NA__SERVER__VERSION`
  (both 0.3.1). A banner asks for a restart when they differ.
- **Exclusive port bind** (`SO_EXCLUSIVEADDRUSE`, no reuse on Windows): a second copy exits with
  "Port 8020 is busy".
- **The console launcher** checks the port first and only opens the app if the manager is already
  running.

**Tested:**
- in a sandbox: live redraw while typing, Enter-to-save, the stale banner, the "cannot reach the
  manager" error, and a second copy refused;
- Adam's two route changes saved on the real manager (not applied).

## Version 0.3.0, 06-Oct-2026: Projects Master Library, Two-Way Project Data, URL Configurator, Live

**Why.** Adam set a new project schema: one `Vale__Projects__MasterLibrary`, with one folder per
project shared by every app.
- `ProjectData__<code>__<Name>__.json` replaces the hundreds of identical `project.json` files.
- Per-app `Content__*` and `UserData__*` buckets sit inside each project.

He also wanted short public URLs, with queries per project and tiny QR short links, managed in the
app.

**Changes:**
- **Fourth lane, *Project data* (`shared`):** two-way, newer wins, never deleted.
  - Mappings gain `DefaultLane` (`code` or `shared`).
  - New mapping `projects` (`Vale__Projects__MasterLibrary`, default `shared`, `*.example` excluded).
  - `Content__*` and `UserData__*` were added to the lane patterns.
  - Data lanes keep their lane all the way down; inside code or shared folders, a lane-named folder
    switches lane.
  - Snapshot now includes project data.
  - `*.lock` added to NeverSync.
- **Tab 03, URL configurator** (`Ui__Urls__.js`), with routes in
  `01__AppData/VirtualServerManager__UrlRoutes__.json`:
  - **app routes** (path → app folder / entry; queries pass through; optional API proxy);
  - **short links** (`{placeholders}` → redirect);
  - validation, URL length shown, and a generated-nginx preview.
- **nginx from the engine:**
  - `routes` renders the site body: root `/srv/vale`, denies, `/_internal/` X-Accel, routes, short
    links;
  - `nginx-test` runs `nginx -t` on a full copy of `/etc/nginx`;
  - `nginx-apply` backs up, installs `/etc/nginx/snippets/vale-site.conf`, wires the site file once,
    reloads, verifies (`/` = 200, `Server__*` = 404), and restores on any failure;
  - `nginx-status` reports the live state.
- **The UI** shows the project-data lane in the matrix and explorer, and the default lane in Edit
  mapping.

**Live, 06-Oct-2026 (approved by Adam):**
1. `prepare-root` created `/srv/vale` and `/srv/vale-sync`.
2. The landing page ("edit 2 - 06-Oct-2026") was pushed.
3. nginx-test, then nginx-apply (hash `a7054f37ef23`):
   - `/` 200 through Cloudflare, with `no-cache`;
   - `/Server__Api/` and `.md` files 404;
   - routes `/valevision/`, `/valespec/`, `/lanterndesigner/`, `/gallery/` live (404 until the apps
     are pushed).

Five connections, all clean.

**Tested on this PC first:**
- the two-way lane on a copy of the library: server edit collected, later PC edit pushed, full
  parity;
- route validation, and the site-file wiring against Shane's live config (idempotent);
- the tab 03 UI.

## Version 0.2.0, 06-Oct-2026: Lanes, Live Explorer, Installable App

**Why.** Apps now hold three kinds of files that must move different ways:
- source code, which Adam pushes;
- heavy content (for example SketchUp / ValeVision exports per project), also pushed from the PC;
- user content and configs made by other people on the server, which must be collected back to the
  PC.

Adam also wanted to see the Linux side live, and to launch the tool from the Start menu with its
server already running.

**Changes:**
- **Three lanes** (code / content / userdata) replace v0.1's "protected" folders:
  - lanes come from folder-name patterns (`LanePatterns`) or each mapping's *Content* and
    *UserData* lists, and are inherited by sub-folders;
  - **Push** sends code (as a mirror) and content (newer wins);
  - **Collect** brings user data down (newer wins). The PC copies it replaces are kept in
    `90__ServerBackups\collect__<date>`. With *with content* it also brings server-only and
    server-newer content;
  - conflicts (a newer copy on the "wrong" side) are listed and skipped unless forced;
  - Seed and Snapshot now work on the user-data lane.
- **One parity rule** (`Na__Parity__Verdict`) drives Compare and the explorer.
- **Live explorer** (Tab 01):
  - the agent's `watch` mode streams the server tree over ONE held ssh connection;
  - the gateway lock is held only for the login;
  - the PC mirror is rescanned every 10 s;
  - `Na__Engine__Annotator` labels about 20k paths in 0.2 s;
  - it hangs up after 90 s unwatched, backs off on drops, and stops on failed logins.
- **PWA:**
  - manifest, service worker and icons (PNG, maskable, ICO, drawn in the Vale palette);
  - a silent start-up launcher (`pythonw`, `--silent --log-file`);
  - a Startup-shortcut installer.
- **UI** split into Core / Explorer / Matrix modules. The CLI's `sync` became `push` and `collect`.

**Testing.** Everything was tested on this PC against a fake server:
- every lane, both directions, conflicts, force options, seed, snapshot;
- live updates (a file created on the "server" appeared as ↓ collect within 5 s);
- every UI dialog.

The service worker did not register inside Claude's embedded browser, where the script loads fine
but registration fails. Check the install in Edge or Chrome.

## Version 0.1.0, 06-Oct-2026: First Build

**Why it exists.** Deploying through GitHub meant pushing everything, then pulling and building on
the server. Adam wants to choose exactly which folders go to the VPS, and to see each PC folder
beside its Linux path. `WebApps\Vale__VirtualServer` becomes the server root itself, so Windows and
Linux keep the same layout. Apps move into it one at a time.

**What was built:**
- the sync engine: mappings, compare, sync with server-side backup, undo, seed, backup, status,
  prepare-root;
- the shared one-connection gateway;
- the local UI on `127.0.0.1:8020`.
