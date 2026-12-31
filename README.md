# AI-ICCC Khammam: compliance monitoring

A web app for NIUM to follow the works and the 16 compliance checks of the AI-ICCC Khammam project in 26 Urban Local Bodies.

- **Map**: smart poles, cameras and network lines of each ULB, with tick-boxes, photos and comments.
- **Software**: applications, AI functions with a baseline and yearly results, command centres.
- **Checks**: 16 checks under 12 reforms. Checks 9 to 12 fill themselves from the records.
- **Reports** and **To do**.

Everything recorded passes two steps: the PIU checks it, then the PDMC approves it. A "yes" passes only with a photo or document.

![The map of the 26 ULBs](docs/images/02-map.jpg)

*The records in the pictures are made up. The plain green stands for the satellite picture.*

Version 1.0.1 is complete for poles, cameras, software, checks, reports, map layers and the two-step approval. **It has no page yet to add people or change passwords, so use it inside the team only.** What else is missing is listed in [docs/next-steps.md](docs/next-steps.md).

## Documents

| Read | To |
|---|---|
| [docs/user-guide.md](docs/user-guide.md) | Use the app. With pictures and worked examples; also as [PDF](docs/user-guide.pdf) |
| [AGENTS.md](AGENTS.md) | Change the code. Start here, person or AI |
| [docs/product.md](docs/product.md) | Know what NIUM wants, the 16 checks, the approval rules and who may do what |
| [docs/architecture.md](docs/architecture.md) | Know how it is built: data model, screens, map, security |
| [docs/api.md](docs/api.md) | Use the API |
| [docs/deploy.md](docs/deploy.md) | Put it on a server, back up, update |
| [docs/next-steps.md](docs/next-steps.md) | See what to build next, and the known limits |

### Work on it with an AI assistant

Give the assistant the whole folder. Tools that work inside a folder, such as Claude Code, read `CLAUDE.md` or `AGENTS.md` by themselves. In a chat, attach the zip and begin with:

> Read AGENTS.md first, then docs/product.md and docs/architecture.md. Then tell me in short what this app does and which rules must stay true. After that I will give you a task.

Then give one task at a time, for example: "Build item 1 of docs/next-steps.md, add tests, and update the documents."

## Start it on a computer

Needs [Node.js](https://nodejs.org) 20.19 or newer. No database has to be installed.

On Windows, double-click `start-windows.bat`. Anywhere else:

```
npm ci
npm run build
npm start
```

Open http://localhost:4310. The first start makes one password for these starting logins and saves it in `storage/PASSWORD.txt`. Note it down and delete that file:

| Login | Who | Can |
|---|---|---|
| `brihaspati@iccc.local` | Contractor | Add points, tick, add proof |
| `piu.suryapet@iccc.local`, and one like it for each ULB | PIU of that ULB | Record and check for that ULB |
| `piu.khammam@iccc.local` | PIU of Khammam, the hub | Also checks software and project-wide answers |
| `pdmc@iccc.local` | NIUM | Approve, approve pole places |
| `admin@iccc.local` | Administrator | Record, correct, settings. Cannot approve |
| `viewer@iccc.local` | Viewer | Read only |

**Lost the password?** Close the app's window, then double-click `new-password.bat` (or run `npm run new-password`). It gives the starting logins one new password and saves it in `storage/PASSWORD.txt`. Note it down and delete that file. Records are not touched.

## Google satellite pictures

The map uses Google's official Map Tiles API. In Google Cloud Console: turn on billing and the **Map Tiles API**, make an API key, allow only your site's address and only that API. Then sign in as administrator and paste it under Settings. Without a key the map shows a free, coarser Sentinel-2 picture.

Google does not allow measuring or tracing its pictures to make map data, so take positions on site with GPS and use the picture only to look at them. It also does not allow storing the pictures.

## OpenStreetMap

Roads, water, buildings and place names inside the 26 ULBs are kept in `data/osm` as map tiles, so the app needs no outside service for them. They are the OpenStreetMap part of Overture Maps, release 2026-12-16, cut to the ULB boundaries. The data is © OpenStreetMap contributors under the Open Database License (ODbL): keep the credit on the map.

Google's terms do not allow its maps together with another map, so the street layers are not offered over Google satellite.

## Map layers

The administrator and the PDMC can add any KML, KMZ or GeoJSON file under **Layers, Upload or change KML layers**. Everyone sees it and can switch it on or off for themselves. The 33 district boundaries and the state boundary come with the app (from OpenStreetMap, December 2026) and can be replaced with an own file in the same place. The map shows nothing outside the state boundary.

## Network lines

Stop the app, then load a KML file with lines:

```
npm run load-network -- network.kml "T-Fiber"
```

## On a server

See [docs/deploy.md](docs/deploy.md). It uses PostgreSQL and HTTPS, and lists what must be done before other people can reach the app.

## Put it in GitHub

The zip holds only what belongs in the repository. Make a **private** repository, unpack the zip, and push its content with `package.json` at the top level. `.gitignore` keeps out `.env`, `storage` (records, photos, passwords), backups and zip files.

Take the files from the zip, never from a computer where the app has been used.

Never commit `.env` or `storage`.
