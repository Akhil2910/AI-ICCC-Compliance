# How it is built

One Node.js program serves the API and the screens. There is no other service.

```mermaid
flowchart LR
  B[Browser: React, MapLibre] -->|/api JSON| S[Node.js, Express]
  B -->|/osm vector tiles| S
  B -->|pictures| E[EOX Sentinel-2]
  B -->|pictures, only with a key| G[Google Map Tiles API]
  S --> D[(PostgreSQL, or PGlite in storage/db)]
  S --> F[storage/files: photos and PDFs]
```

| Part | Used | Why |
|---|---|---|
| Server | Express 5 | Small and well known; errors in async routes reach one handler |
| Database | PostgreSQL through `pg`, or PGlite | Same SQL on one PC without installing anything, and on a server |
| Uploads | multer, in memory, 15 MB | The type is read from the bytes before anything is written |
| Screens | React 19, Vite | No state library, no router library, no component library |
| Map | MapLibre GL | Open source, draws thousands of points smoothly |

## Data model

```mermaid
erDiagram
  users ||--o{ sessions : has
  users ||--o{ entries : "records, checks, approves"
  points ||--o{ entries : "item_type point"
  software ||--o{ entries : "item_type software"
  software ||--o{ ai_measures : has
  ai_measures ||--o{ ai_values : "one a year"
  entries ||--o{ files : "same item and key"
  points ||--o{ history : "same item"
```

| Table | Holds |
|---|---|
| `users` | Login, name, `role` (admin, contractor, piu, pdmc, viewer), `ulb` for a PIU, `active` |
| `sessions` | Hash of the cookie, 7 days |
| `settings` | `google_maps_key` |
| `points` | Poles and cameras. `kind` tells them apart; camera fields are empty for poles |
| `network_links` | Lines loaded from KML by `scripts/load-network.js` |
| `software` | Applications, AI functions, command centres |
| `ai_measures`, `ai_values` | Baseline and yearly values |
| `entries` | Every tick and every check answer, with its status |
| `files` | Proof. The file itself is in `storage/files` under a random name |
| `reports` | Reports; their file is in `files` with `item_type = 'report'` |
| `history` | One line for each change |
| `map_layers` | Uploaded layers, as GeoJSON text. `slot` `districts` or `state` replaces the built-in one |

**Items.** Ticks, files and history can belong to different things, so they point to them by `item_type` and `item_id` and not by a foreign key:

| `item_type` | `item_id` | `key` of its ticks |
|---|---|---|
| `point` | id | foundation, erected, working / installed, connected, working |
| `network` | id | laid, working |
| `ulb` | ULB code | connected |
| `software` | id | built, in_use / built, working |
| `check` | `3:SRP` or `5` | `answer` |
| `measure` | id | files only: `0` for the baseline, else the year |
| `report` | id | files only |

`findItem()` in `server/access.js` is the one place that knows them all. A new kind of item starts there.

`entries` has one row for each item and key. The row is the present state; the past is in `history`.

## A tick, from click to count

1. `Item.jsx` sends `PUT /api/items/point/12/entries/foundation` with `{ value: 'yes', comment }`.
2. `entries.js` finds the item, checks the right with its ULB, checks the value against `TICKS`, saves the row and writes the history, in one transaction.
3. The photo goes to `POST /api/items/point/12/files` with `key = foundation`.
4. The PIU and the PDMC decide with `POST /api/entries/:id/decide`. It also carries the time of recording that the officer saw. If the entry changed meanwhile, the decision is refused.
5. `GET /api/points` gives each point its `stage` (recorded) and `approved_stage`. `summary()` in `overview.js` counts both for each ULB and for the project. Nothing is stored twice, so counts cannot go wrong.

## Screens

The address after `#` is the page: `#/map/SRP/12`, `#/checks/SRP`, `#/software/19`, `#/map/layers`.

- `useLoad(url)` loads and reloads; `useSave()` runs a change, blocks the button and keeps the error text.
- After a change, a component reloads from the server. Nothing is guessed on the screen.
- Map and To do load again when the window gets the focus back.
- `Item.jsx` is used for every kind of item. Change it once and all follow.

## Map

Layers from bottom to top: background colour, satellite picture (`sat`), cover outside the state (`outside`), ULB fill, streets (`osm-…`), uploaded layers (`over-…`), ULB line, network, points. ULB names are HTML buttons, so they work with the keyboard.

| Background | Satellite picture | Streets |
|---|---|---|
| `google` | Google, with or without road names | never |
| `streets` | Sentinel-2 | roads, water and names |
| `map` | Sentinel-2 outside the ULBs | full street map |
| `satellite` | Sentinel-2 | none |

**Streets:** `data/osm/{z}/{x}/{y}.pbf`, 801 vector tiles, zoom 10 to 14, already compressed, 4.4 MB. Outside the ULBs the server answers 204. Tile layers: road, rail, water, stream, green, civic, building, place. Road property `r` is the class (1 highway to 7 path), `n` the name, `f` the number. How they were made: `tools/map-data/`.

**To add a new background picture** (for example NIUM's high-resolution imagery):

1. Turn the imagery into web map tiles (`{z}/{x}/{y}` as JPG or WebP, or one PMTiles file). A GeoTIFF cannot be shown directly.
2. Serve the tiles from the app, like `/osm` in `server/app.js`, or from another host. In that case add the host to the Content-Security-Policy.
3. Add an entry to `BACKGROUNDS` in `MapPage.jsx`.
4. In `MapView.jsx`, next to `EOX`, give its address, `maxzoom`, bounds and credit, and let the effect that calls `put()` choose it.
5. Streets may be drawn over it if its licence allows. They may not be drawn over Google.

**KML** is read in the browser (`kml.js`), cleaned on the server (`clean()` in `layers.js`: only shape, name and description are kept) and stored as text. Limits: 40 MB, 50,000 shapes, 1,000,000 corners, and at least one point in Telangana. If all names in a KML are the same, the reader looks for a better field, such as DISTRICT.

## Security

- Passwords: scrypt with a salt. Session cookie: random, only its hash is stored, `HttpOnly`, `SameSite=Lax`, `Secure` with `HTTPS=yes`.
- Eight wrong tries for one address and email lock it for 10 minutes. The count is in memory, so it starts again when the app restarts, and more than one copy of the app would each count alone.
- Each route checks the right. `test/rights.test.js` tries every changing action with every login.
- SQL only with parameters. Uploaded files only JPG, PNG, WebP and PDF, checked by content. File names from users are never used on disk.
- Everyone who is signed in can read everything, including the Google key, because the browser needs it. Protect the key in Google's console by allowing only the site's address.

## Measured

On a normal laptop-size machine with the built-in database, 200 poles, 9,598 cameras and 14,695 entries: `/points` 0.4 s (4.5 MB), `/overview` 0.3 s, map ready in about 2 s. In a test the program was killed while saving; all 1,012 saves it had confirmed were still there.
