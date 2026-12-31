# API

All addresses start with `/api`. JSON in and out. Sign in first; the session is a cookie. Every request that changes something needs the header `X-App: iccc`. Errors answer `{ "error": "text for the person" }` with 400 (wrong input), 401 (sign in), 403 (not allowed), 404, 429 (too many tries) or 500.

"Recorder" below means contractor, administrator, or the PIU of that ULB. For things of the whole project it means the PIU of Khammam.

| Method and address | Who | Does |
|---|---|---|
| POST `/login` | anyone | `{ email, password }`, sets the cookie |
| POST `/logout` | anyone | Ends the session |
| GET `/config` | signed in | The person, the Google key, number of sample records |
| GET `/ulbs` | signed in | Boundaries of the 26 ULBs, GeoJSON |
| GET `/points` | signed in | All poles and cameras with `ticks`, `stage`, `approved_stage`, `photos` |
| POST `/points` | recorder | Adds a point. The ULB comes from the position |
| PUT `/points/:id` | recorder | Changes it. Moving an approved pole takes its approval away |
| POST `/points/:id/site` | PDMC, administrator | `{ approved: true or false }` for a pole place |
| DELETE `/points/:id` | administrator | Deletes the point and its ticks. History stays |
| GET `/network` | signed in | Network lines |
| GET `/items/:type/:id` | signed in | Ticks, files and the last 100 history lines of one item |
| PUT `/items/:type/:id/entries/:key` | recorder | `{ value, comment }`. `yes`/`no` for ticks; `yes`/`not_yet`/`na` for a check, with key `answer` |
| POST `/items/:type/:id/files` | recorder; for reports also PDMC | Form with `key` and `file` |
| POST `/entries/:id/decide` | PIU of the ULB, then PDMC | `{ action: 'pass' or 'return', reason, recorded_at }` |
| GET `/todo` | signed in | What waits for this person, oldest first, at most 200 |
| GET `/files/:id` | signed in | The file |
| DELETE `/files/:id` | administrator | Deletes a file. No button for it yet |
| GET `/overview` | signed in | Counts for each ULB, the project and the software |
| GET `/checks?ulb=SRP` | signed in | The 16 checks with answers of that ULB; without `ulb`, how many ULBs said yes |
| GET `/software` | signed in | Software with ticks, measures and yearly values |
| PUT `/software/:id` | recorder of the project | Name, description, coverage, improves, comment |
| POST `/software/:id/measures` | recorder | A measure with its baseline, AI functions only |
| PUT `/measures/:id/baseline` | recorder | `{ baseline, reason }` |
| PUT `/measures/:id/values/:year` | recorder | `{ value, comment }`, year 1 to 15. An empty value removes the year |
| GET `/reports` | signed in | Reports and the list of kinds |
| POST `/reports` | recorder of the project, PDMC | `{ kind, title, report_date, comment }`. Then add its file as item `report` |
| GET `/map-layers` | signed in | List of layers, the two boundaries first |
| GET `/map-layers/:key/data` | signed in | Shapes, GeoJSON. `key` is `districts`, `state` or an id |
| POST `/map-layers` | PDMC, administrator | `{ name, color, show_names, file_name, data, slot }`. `slot` replaces a boundary |
| PUT `/map-layers/:id` | PDMC, administrator | Name and colour, and `data` for a new file |
| DELETE `/map-layers/:id` | PDMC, administrator | Deletes it. A boundary goes back to the built-in one |
| PUT `/settings/google` | administrator | `{ key }` |
| DELETE `/samples` | administrator | Removes the sample records |

`:type` and `:id` are explained under "Items" in `architecture.md`.

## Example

```
curl -c jar -H 'X-App: iccc' -H 'Content-Type: application/json' \
  -d '{"email":"brihaspati@iccc.local","password":"…"}' http://localhost:4310/api/login

curl -b jar -H 'X-App: iccc' -H 'Content-Type: application/json' \
  -d '{"kind":"pole","code":"SP-SRP-07","lat":17.151316,"lng":79.627885,"place":"Rythu Bazaar, east gate","area":"Ward 12","units":["PTZ camera"]}' \
  http://localhost:4310/api/points
# {"id":10}

curl -b jar -X PUT -H 'X-App: iccc' -H 'Content-Type: application/json' \
  -d '{"value":"yes","comment":"M25 concrete"}' http://localhost:4310/api/items/point/10/entries/foundation

curl -b jar -H 'X-App: iccc' -F key=foundation -F file=@photo.jpg http://localhost:4310/api/items/point/10/files
```
