# Read this first

Guide for anyone, person or AI assistant, who changes this code. Read it whole before the first change. It says what the app is, which rules must stay true, where things are, and how to make the usual changes.

## What this is

A light web app for NIUM to monitor the AI-ICCC Khammam project in 26 Urban Local Bodies (ULBs) of Telangana. It records works (200 smart poles, 9,598 cameras, network, software) and 16 compliance checks under 12 reforms. Each "yes" needs proof and passes two officers: PIU, then PDMC.

It is not a live camera monitor, not an operation and maintenance system, and not connected to any other tracker.

| Word | Means |
|---|---|
| ULB | Urban Local Body, a town. Has a three-letter code, e.g. `SRP` Suryapet, `KMM` Khammam |
| PIU | Project Implementation Unit, the officer at a ULB. First step: checks |
| PDMC | Project Development and Management Consultancy at NIUM. Second step: approves |
| Hub | Khammam (`KMM`). Its PIU also checks things that belong to the whole project |
| Contractor | Brihaspati Technologies |
| Point | A smart pole or a camera on the map |
| Tick | One tick-box of a point, a network line, a ULB or a software item |
| Entry | One saved tick or one check answer, with its place in the approval path |
| Proof | A photo or PDF attached to the same tick or answer |
| Check | One of the 16 compliance questions |

## Run and test

Node.js 20.19 or newer. No database to install.

```
npm ci
npm run build      # screens -> web/dist
npm start          # http://localhost:4310
npm test           # 38 tests, about 6 seconds, needs a build only for the pages
```

- Password of the starting logins: `storage/PASSWORD.txt` after the first start. For a test copy use your own folder and password: `STORAGE_DIR=/tmp/try FIRST_PASSWORD=some-password npm start`.
- Work on screens with live reload: `npm start` in one window, `npm run dev` in another.
- `TEST_DATABASE_URL=postgres://…` runs the same tests on a PostgreSQL server, in a temporary schema that is removed afterwards. Do this after any change to SQL.
- Tests start the real app on a free port with an empty database. Nothing is mocked. See `test/helper.js`.

## Rules that must stay true

Decided by NIUM. Do not change them unless NIUM asks. Reasons are in `docs/product.md`.

1. **Two steps.** contractor or PIU records → PIU checks → PDMC approves. An entry recorded by a PIU starts as checked, because the PIU has seen it.
2. **No proof, no pass.** A "yes" passes PIU or PDMC only when a file is attached to the same tick (`files.key` = the tick's key).
3. **Nobody decides on their own entry**, and the administrator can never check or approve entries.
4. **A changed entry starts again.** Saving a new value or comment clears both decisions.
5. **Two numbers.** Every count has `recorded` and `approved`. Never show one as the other.
6. **A stage counts only when the stages before it are done** (`stageOf` in `shared/config.js`).
7. **History is never deleted**, and every change writes a line to it with `log()`.
8. **Sample records** (`is_sample`) are never counted.
9. **The server decides.** Hiding a button is a courtesy; each route checks the right itself.
10. **OpenStreetMap is never drawn over Google's pictures.** Google's terms forbid its maps together with another map. The credits of Google, OpenStreetMap and Sentinel-2 stay on the map.
11. **Google's pictures are never saved or traced.**
12. **No secrets in the repository**: `.env`, `storage/`, passwords, map keys.

## Where things are

```
shared/config.js     lists, tick-boxes, stages, targets, stageOf(), change()   <- used by server and screens
shared/access.js     who may do what: canRecord, canCheck, canApprove, …       <- used by server and screens
data/                boundaries, the 16 checks, software list, map tiles
server/index.js      start and stop, .env, port
server/app.js        security headers, order of routes, error answers
server/db.js         q() and tx() over PostgreSQL or the built-in database; the lock
server/schema.sql    all tables; runs on every start, so it must be repeatable
server/seed.js       fills an empty database once
server/access.js     mustRecord, mustBeAdmin, findItem()
server/lib.js        input checks (text, number, oneOf, someOf), errors, passwords, ulbAt(), log()
server/routes/       one file for each subject
web/src/App.jsx      pages, address after #, sign-in state
web/src/MapPage.jsx  map page: side panel, legend, layers
web/src/MapView.jsx  the MapLibre map itself
web/src/Item.jsx     tick-boxes, proof, decision, history of ANY item
web/src/ui.jsx       useLoad, useSave, Field, Choices, Status, Bar
web/src/styles.css   all styles
scripts/             load-network, new-password
tools/map-data/      how data/osm and the boundaries were made
test/                app.test.js (behaviour), rights.test.js (every action by every login), ulbs.test.js (all 26 ULBs, up to approval)
```

More: `docs/architecture.md` (data model, flows), `docs/api.md` (every route), `docs/deploy.md` (server), `docs/next-steps.md` (what is missing, in order), `docs/user-guide.md` (screens).

## How to make the usual changes

**Add a tick-box**, e.g. "Painted" for poles: add it to `TICKS.pole` in `shared/config.js` in the right place, and a stage with the same key to `STAGES.pole`. Counts, screens, map colours and history follow. If it goes between two others, older points drop back to the stage before it until it is ticked; tell NIUM.

**Add a choice** (camera type, purpose, unit): add it to its list in `shared/config.js`. Do not rename one that is in use; saved records keep the old word.

**Change the text of a check:** `data/checks.json`. `scope` is `ulb` (answered for each ULB), `project` (once) or `auto` (counted; bars are made in `server/routes/overview.js`). Never reuse a number: answers are saved under `no`.

**Add a field to points:** a line `ALTER TABLE points ADD COLUMN IF NOT EXISTS …` at the end of `server/schema.sql`; then `read()`, `COLS` and `LABELS` in `server/routes/points.js`; then `PointForm.jsx` and `PointPanel.jsx`; then a test.

**Add a kind of right:** a function in `shared/access.js`, used by the route and by the screen; then a line in `ACTIONS` in `test/rights.test.js`.

**Add a route:** a file in `server/routes/`, listed in `server/app.js` after the sign-in check. Check the right first, read input with the helpers of `server/lib.js`, use `db.tx` when more than one table changes, call `log()`.

**Add a page:** a component in `web/src/`, then `page`, `tabs` and the list of pages in `App.jsx`.

**Add a background picture**, e.g. high-resolution imagery: see `docs/architecture.md`, "Map".

## Things that surprise

- **No migrations tool.** `schema.sql` runs on every start. Only add (`IF NOT EXISTS`); never write something there that fails or changes data the second time.
- **Everything has to work on both databases**: PostgreSQL and the built-in PGlite, which is PostgreSQL inside Node with one connection. Inside `db.tx(async (q) => …)` use `q`, never `db.q`: on PGlite that waits for ever.
- **One program at a time** may open the built-in database. A second start answers "The app is already running". Close the app before running a script on it. There is no such lock on macOS.
- **`item_id` is text** everywhere: a point's id as text, a ULB code, or for checks `3:SRP` (check 3 in Suryapet) and `5` (project check 5).
- **Every request that changes something needs the header `X-App: iccc`.** It stops other websites from acting with a signed-in session. `web/src/api.js` sends it.
- **The browser gets `/points` whole** (4.5 MB for 9,798 points). Let the web server compress it; see `docs/deploy.md`.
- **Content-Security-Policy** in `server/app.js` lists every outside host. A new picture service must be added there or the browser blocks it silently.
- **Order of map layers matters.** `outside` covers everything beyond the state, `ulb-shadow` is the mark that streets and uploaded layers go under.
- **Labels on the map need no font server**: `text-font` starts with "Inter Variable", which comes with the app.
- **Stop with Ctrl+C twice.** One press is ignored, because it is also "copy" on Windows.
- Text on screen is plain English, in short sentences, and says what to do next. Keep that tone. Indian number grouping (`en-IN`).

## Before you hand over a change

1. `npm run build` and `npm test`. After SQL changes, also with `TEST_DATABASE_URL`.
2. A new rule or right has a test that fails without it.
3. Open the page you changed as the contractor, the PIU and the PDMC, once wide and once at phone width.
4. The documents still say what the app does. Pictures in the user guide are in `docs/images/`.
