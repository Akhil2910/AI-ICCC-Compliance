# Put it on a server

For one computer nothing here is needed: use `start-windows.bat` or `npm start`.

## Before anyone outside the team can reach it

- [ ] **Replace the starting logins.** They are the same in every copy of this code and share one password. There is no page for adding people yet; it is the first item in `next-steps.md`. Until then, use the app only inside the team.
- [ ] HTTPS is on.
- [ ] A daily backup runs, and restoring it was tried once.
- [ ] The Google key, if used, allows only the site's address and only the Map Tiles API.
- [ ] Sample records are removed under Settings.

## Steps

1. Install Node.js 20.19 or newer (the current LTS) and PostgreSQL 14 or newer. Tested with PostgreSQL 16.
2. Make an empty database and a database login that owns it.
3. Copy the code to the server and run `npm ci` and `npm run build`.
4. Copy `.env.example` to `.env` and set:

   ```
   DATABASE_URL=postgres://iccc:PASSWORD@localhost:5432/iccc
   STORAGE_DIR=/var/lib/iccc
   HTTPS=yes
   ```

   Leave `HOST` out when the web server runs on the same machine. The app then answers only to it.
5. Run `npm start` once. Tables are made and the first password is written to `PASSWORD.txt` in the storage folder. Note it and delete the file.
6. Keep it running as a service. For example with systemd, `/etc/systemd/system/iccc.service`:

   ```
   [Service]
   User=iccc
   WorkingDirectory=/opt/iccc
   ExecStart=/usr/bin/node server/index.js
   Restart=always
   [Install]
   WantedBy=multi-user.target
   ```
7. Put a web server with HTTPS before it. For example nginx:

   ```
   server {
     listen 443 ssl;
     http2 on;
     server_name iccc.example.in;
     ssl_certificate     /etc/ssl/iccc.pem;
     ssl_certificate_key /etc/ssl/iccc.key;
     client_max_body_size 45m;
     gzip on;
     gzip_proxied any;
     gzip_types application/json text/css application/javascript image/svg+xml;
     location / {
       proxy_pass http://127.0.0.1:4310;
       proxy_set_header Host $host;
       proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
       proxy_set_header X-Forwarded-Proto $scheme;
     }
   }
   ```

The nginx and systemd examples have not been run as part of this project. The app itself was tested with PostgreSQL and `HTTPS=yes`.

HTTPS is needed for more than safety: phones give "Use my location" only to secure sites, and with `HTTPS=yes` nobody can sign in over plain HTTP.

Run one copy of the app. The count of wrong passwords is kept in memory.

## Settings in `.env`

| Name | Default | Means |
|---|---|---|
| `DATABASE_URL` | empty | PostgreSQL address. Empty: built-in database in the storage folder |
| `STORAGE_DIR` | `storage` | Photos, reports, built-in database |
| `PORT` | 4310 | |
| `HOST` | 127.0.0.1 | `0.0.0.0` lets other machines in; only behind HTTPS |
| `HTTPS` | empty | `yes`: secure cookie, and the address of the person is read from the web server before it |
| `FIRST_PASSWORD` | made up | Password of the starting logins, used only on the very first start |

## Backup

The database and the folder `STORAGE_DIR/files` belong together. Copy both every day, for example `pg_dump iccc` and a copy of the folder. With the built-in database, stop the app and copy the whole storage folder.

## Update

1. Back up.
2. Replace the code, but keep `.env` and the storage folder.
3. `npm ci`, `npm run build`, start again. New tables are made by themselves; records stay.

## Outside services

| Service | For | Without it |
|---|---|---|
| `tiles.maps.eox.at` | Free satellite picture (Sentinel-2 cloudless by EOX) | The satellite background stays empty; everything else works |
| `tile.googleapis.com` | Google satellite, only with a key | Not used |

The free picture is a public service of EOX with its own terms. Read them at `https://s2maps.eu` before wide use on a public site.
