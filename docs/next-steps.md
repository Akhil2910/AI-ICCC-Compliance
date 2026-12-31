# What is missing, in order

Nothing on this page is built. Each item says what NIUM asked for and where to start.

## Before real use

1. **People and passwords.** The administrator adds a login with role and ULB, switches one off (`users.active` exists), sets a new password; everyone can change their own. Without it the app must stay inside the team. Start: a new `server/routes/users.js`, a section in `Settings.jsx`, `hashPassword()` in `server/lib.js`. End the sessions of a person whose password or role changes. Never delete a user; history needs the name.
2. **Real names of the PIU officers.** Every ULB has a starting login, such as `piu.kodad@iccc.local`, all with one shared password. Replace them with the officers NIUM names.
3. **Final reporting structure** from NIUM. If a step is added, change the states in `schema.sql`, `entries.js`, `Status` in `ui.jsx`, `Decide` in `Item.jsx` and `todo`.

## Asked for by NIUM

4. **Bulk upload of points** in a fixed format (CSV or Excel), for the existing cameras of Warangal and Karimnagar and for poles. Show a check of all rows before saving: position outside every ULB, ID used twice, unknown type. Use `read()` in `points.js` for each row and one transaction for all.
5. **High-resolution satellite imagery** that NIUM will send. See "Map" in `architecture.md`.
6. **Complaints** that come in directly, with place, photo and status. Check 13 can then count itself: 90% in 7 days, urgent ones in 24 hours. Citizens' names and numbers are personal data; show them only to those who need them.
7. **Schedule.** Load the action plan when it is final and show planned against done, simply.
8. **Network on the screen.** Lines load from the command line today and their ticks (Laid, Working) can be saved only through the API: the map draws the lines, but clicking one does not open it.

## Known limits

- **To do** shows the 200 oldest. Add pages when more wait.
- **Files** can be removed by the administrator only through the API.
- **Files of a deleted point** stay in the storage folder and the `files` table.
- **A new photo on an approved entry** does not start the approval again. The history shows it.
- **All points load at once.** Fine for the planned 9,798. Beyond about 30,000, load by ULB or as map tiles.
- **The ULB list shows 200 points**; the map shows all.
- **Built-in database on macOS** has no lock against opening it twice.
- **Google satellite** was tested with imitated answers from Google, not with a real key.
- **Suggested poles in Suryapet** are from map data. Nobody has surveyed them.
- **English only.** Telugu would help site staff.
