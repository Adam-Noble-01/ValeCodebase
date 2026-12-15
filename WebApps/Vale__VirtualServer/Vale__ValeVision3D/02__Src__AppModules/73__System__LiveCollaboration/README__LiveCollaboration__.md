# Live Collaboration

Agents and people working in one project at the same time. A save by one appears in every other open window as it
lands, with no reload; a chip at the top says an agent is at work and on what; a window's save never puts back what
someone else saved.

Ported from TrueVision 3D (v2.190.23, v2.190.28 and v2.190.40) for ValeVision 3D v2.99.65, 15-Dec-2026. Adam: "I want
to add the same feature to ValeVision 3d but because its on a live server the agent needs to have access like a user
to make live server realtime file edits."

## What a Person Sees

| Thing | Where | Means |
|---|---|---|
| The Live dot | Top right, beside the title | This window is hearing the project's changes |
| The agent chip | Left of the Live dot, orange | An agent is at work: its name and a few words on what it is doing |
| A toast | Bottom | Someone else saved: who, and what changed |
| A notice with Put mine back | Under the chip | Both of you changed the same sheet or scene: theirs was kept, yours is set aside and can be put back |
| Follow | `&vvFollow=1` on the address, or the chip's Follow | This window goes to the sheet or scene the agent is on, with a caption: "Step 3 of 9: Dimensions" |

## Who Gets It

Anyone who may use the Layout Editor: managers and app admins on a computer. Never a client link, a tablet or a
phone: a reader never saves, so has nothing to merge. On a server without the live routes the window works as it
always did.

## How It Works

1. **The feed** (`Na__LiveCollab__Feed__.js`) asks the server for the project's events every two seconds: who
   changed which keys, and who is at work.
2. **The apply unit** (`Na__LiveCollab__Apply__.js`) takes a change into the open window: drawings (sheets, plans,
   elevations), scenes and their groups, sections and drawing notes live; any other key is named with a Reload
   button.
3. **The merge** (`Na__LiveCollab__Merge__.js`, pure, proved in node) compares three copies record by record: the
   one this window loaded, this window's, and the server's. Only theirs changed: theirs is taken. Only mine: mine
   stays. Both: theirs wins and mine is set aside for Put mine back.
4. **The checked save** (the record client, `03__AppUtils/Na__AppUtils__LocalProjectMirror__.js`) writes only the
   keys this window changed, and runs the same merge on a key someone else changed since this window saw it.
5. **The chip** (`Na__LiveCollab__Chip__.js`) and **Follow** (`Na__LiveCollab__Follow__.js`) are what shows.

## An Agent Is a User

- An agent signs in with a Vale account of its own, at the drawings level, and works through the same routes as a
  person. Nothing is special to agents but the chip.
- Its page's address names it: `?vvActor=agent:<name>`. Every save from that page carries the name, and other
  windows show it.
- It says what it is doing with a presence note: a few words and a focus (`sheet`, `drawing`, `scene`, `view`,
  `step`, `steps`, `title`).
- The MCP's side is `96__Dev__McpServer__Python/Na__ValeVisionMcp__Tools__LiveCollab__.py`: `vv3d_presence`,
  `vv3d_live_events`, `vv3d_watcher_open`, `vv3d_live_signin`, and `vv3d_open` with `target: "live"`. The agent
  never types or reads a password: a person signs in once, in a real window, and the session is kept on that PC by
  Windows for that Windows user.

## The Server's Side

`Server__Api/Api__ValeVision3D/ValeVision3D__Api__LiveEvents__.py`, behind the drawings level:

| Route | What |
|---|---|
| `live_events` | The project's events since a point, and who is at work |
| `live_presence` | An agent's or a person's note: what it is doing, and where |
| `live_drawings` | The drawings block as the server holds it now, for the merge |

Every write to the record that names its keys is announced to the project's open windows. The state is one small
file per project in the app's user data; a window that hears nothing for a while just asks again.

## Rules That Bite

- **This folder never imports a Layout Editor module directly.** The editor is loaded on demand: a static import
  here would pull it into every boot. Ask the loader (`Na__LeLoad__Require`) and take what it gives.
- **What the app writes on its own is not an edit.** A window that only looks at a sheet with a 3D viewport draws
  the picture, uploads it and writes its slot. The merge leaves `Viewport__SnapshotAsset` out when it asks whether
  this window changed a sheet; without that, a watching window held every later change back as a clash.
- **A record is merged whole.** Two people on the same sheet at once is a clash, however far apart their edits.
- **The apply unit asks whether a drawing is being drafted with `Na__DrawDraft__GetActive()`**: ValeVision's own
  name for it.

## Limits Today

- The Dev menus' whole-record save still replaces the scenes key with the window's own copy.
- Sections are merged whole, not section by section.
- A change to any other key is named with Reload, not taken in live.
- A person's change shows as a toast, not a chip.
- A plan or elevation scene made for a drawing can show an empty group in a follower's carousel until it reloads.
- A follower picks up an agent's presence note up to two minutes old.

## Files

| File | What |
|---|---|
| `Na__LiveCollab__.js` | The door: starts the rest, registers the merges with the record client |
| `Na__LiveCollab__Feed__.js` | The project's events, every two seconds |
| `Na__LiveCollab__Apply__.js` | A change taken into the open window |
| `Na__LiveCollab__Merge__.js` | The three-way merge, pure |
| `Na__LiveCollab__Chip__.js` | The Live dot, the agent chip, the notices |
| `Na__LiveCollab__Follow__.js` | Follow, and the step caption |
| `Na__LiveCollab__Styles__.css` | Their styles, imported by the core stylesheet index |
