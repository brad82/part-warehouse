# Parts Warehouse

Local parts index app: browse/search parts, track stock
and print data, preview STLs, scan labels, and print bag labels.

```sh
npm install
npm run import -- --csv <path>   # a parts CSV → the active project's db (re-runnable; keeps stock/print data)
npm run dev      # API on :4000, web on http://localhost:3000, image scraper on :50051
npm run dev:core # the same without the image scraper
npm test && npm run typecheck && npm run lint
```

- Layout: `apps/api` (Fastify), `apps/web` (React), `apps/cli` (import and
  other one-off commands), `apps/image-scraper` (optional, gRPC), `apps/terminal` (green-screen telnet terminal, Rust),
  `packages/db` (SQLite schema + repositories), `packages/shared` (zod
  schemas, used everywhere), `packages/labels` (label SVG renderer and
  barcodes), `packages/label-pdf` (labels to PDF),
  `packages/image-scraper-proto` (the scraper's gRPC contract and client).
- Projects: the app-bar picker switches between projects or makes a new
  one. Each is a folder in `data/` with its own `parts.db`, `part-images/`
  and `models/` (its STL files; parts' file paths are relative to it).
  `data/app.json` remembers the active project and the label printer, which
  stay put across projects.
- Part images: any part can have one (Image tab, or the only preview for
  parts without an STL). Upload, drop, paste or take a photo; images are
  centre-cropped to a 1024 px square in the project's `part-images/`. Without an STL,
  labels print the image instead of the 3D render.
- Image scraper (optional): with `IMAGE_SCRAPER_URL` set, the API asks
  `apps/image-scraper` to find the image on a part's Supplier link. It
  tries a plain fetch, then headless Chromium (`npm run browser:install -w
  apps/image-scraper` once). It never solves robot checks; to solve one
  yourself, run with `PAGE_BROWSER_HEADED=1` and a Chromium window opens
  for it. Its cookies stay in `data/browser-profile/`.
- CLI: `npm run cli -- --help`. Commands use the project active in the
  app; pick another with `--project <slug>`, or any db with `--db <path>`:
  `npm run cli -- import --csv <path> --project <slug>`.
- Label templates are stored in the db (built-ins from
  `apps/api/templates/*.json`, added only when missing), rendered to SVG by
  `packages/labels` and to PDF by `packages/label-pdf`, one label per page.
  A template's `rotation` (0, 90 or 270) turns a landscape design onto a
  label that feeds narrow edge first, such as the Dymo 30252 address label.
- Box labels (one box per sub-assembly): `npm run cli -- box-labels A01 A02`
  (or `--all`) writes `box-labels.pdf` on the bag label's DYMO 30857 badge:
  module, name, a large QR code of the code (`A01`) and the code in big
  text. Print by hand: `lp -d <printer> -o media=w167h288 box-labels.pdf`.
- One `import` command takes any parts CSV, passed with `--csv`. Required columns: Code, Module, Module
  name, Sub-assembly, Sub-assembly name, Group, Group name, Part, Revision,
  Part name, Qty per build, Notes. Optional `Part type` (id or name; without
  it, existing parts keep their type and new ones are Printed) and
  `Colour / material` (split into colour + material). Every other column is
  matched to an attribute by key or label, ignoring case; unmatched columns
  are skipped with a warning. An empty cell clears that attribute.

- SQLite (`data/<project>/parts.db`) is the source of truth after import. Schema:
  `packages/db/migrations/001_initial.sql` (edit it, delete the db, re-import).
- Parts have a type (Printed, Purchased, …) and typed attributes (colour,
  material, print time, SKU, supplier, price in CAD, …). Edit both on the
  Settings page (gear icon). Built-in attributes (colour, material, print time,
  filament, file path/version) are read by the app, so their key and type are
  fixed. Values live in `part_attributes`; the import only writes the
  attributes that have a column in the CSV.
- STL viewer colours: Settings → STL Preview (`preview_colours` table). A part
  previews in the colour whose name matches its Colour attribute (ignoring
  case); no match shows Black with a dismissible notice.
- Add parts (e.g. purchased hardware) with the + next to the search box. The
  code uses the same `A00-000-000` scheme; the next free number is suggested.
- Frontend follows the ExpressPass web architecture (feature folders,
  Container/Provider/Page, `model/` hooks, RTK Query, MUI).
- Labels: the API renders each label as a PDF the size of its template (bag:
  58.76×101.6mm, the DYMO LabelWriter 450's 30857 badge page). Pick the
  printer in Settings → Label printing (the API machine's CUPS printers)
  and Print sends labels straight to it, picking the driver's matching paper
  size. With none picked, Print opens the PDF in a new tab to print with ⌘P.
  In Docker, set `CUPS_SERVER=host.docker.internal` and share the printer on
  the host.
- Barcodes (Code128 + QR) encode the part code only, e.g. `A01-001-001`.
- Camera scanning needs `localhost` or HTTPS (browser rule). Handheld USB
  scanners work anywhere via the dialog's text field.
- iPad: `npm run dev` prints a `Network:` URL. Open it in Safari on the same
  Wi-Fi → Share → Add to Home Screen. It opens full screen like an app. The
  Mac must stay on with `npm run dev` running.
- iPad camera scanning needs HTTPS with a cert the iPad trusts:
  `brew install mkcert && mkcert -install`, then in `parts-warehouse/`:
  `mkdir certs && mkcert -cert-file certs/cert.pem -key-file certs/key.pem <mac-ip> localhost`.
  AirDrop `$(mkcert -CAROOT)/rootCA.pem` to the iPad, install the profile, and
  enable it under Settings → General → About → Certificate Trust Settings.
  Restart `npm run dev`; the URL becomes `https://`. Re-add the home screen icon.
- Green screen (`apps/terminal`, a Rust crate; needs `cargo`): an
  AS/400-style telnet terminal for handhelds like the MC9090. `npm run
  dev:terminal` (also part of `npm run dev`) listens on port 2323; try it with
  `telnet localhost 2323` (`brew install telnet`). Unit tests: `npm run
  test:terminal`. Menu: 1 Work with parts (search, page, 2=Adjust,
  5=Display), 2 Display part, 3 Adjust stock (R=Receive, I=Issue, C=Count),
  4 Stock count, 5 Put away (scan a location label, then parts, to move
  them there; F4=Undo). Scan a label on any screen with a scan field; a
  location label on the menu opens Put away. Commands work too:
  `WRKPRT tracks`, `DSPPRT A01-001-001`, `ADJSTK`, `PUTAWY LOC-0001`, `SIGNOFF`. Keys: F3=Exit,
  F2=Cancel (F12 and Esc too), F5=Refresh, F7/F8 or PgUp/PgDn=page, Tab=next field.
  Screen size comes from the client, else `TERM_COLS`×`TERM_ROWS` (28×16);
  `TERM_IGNORE_NAWS=1` forces those. `SYSTEM_NAME` (top right of every
  screen) defaults to `SCDEV` locally and `SCPROD` in Docker. No sign-on, so anyone on the LAN can
  connect and change stock.
- Wavelink TE on the MC9090: new Telnet VT session, emulation VT220, host =
  the Mac's LAN IP, port 2323 (23 with Docker). Set the scanner to send
  Enter after each barcode.

## Docker

```sh
cp docker-compose.override.example.yml docker-compose.override.yml   # then edit paths
docker compose up -d --build   # http://localhost:3000 (WEB_PORT=8080 to change)
docker compose run --rm -v "/path/to/parts.csv:/import/parts.csv:ro" \
  cli import --csv /import/parts.csv   # a parts CSV → the active project
```

- Projects live in the `parts-data` volume, not `data/`. To bring over a
  local one, stop `npm run dev` first (flushes `parts.db-wal`), then:
  `docker compose stop api && docker compose run --rm -v "$PWD/data:/src:ro" api cp -r /src/snowcat /data/ && docker compose start api`.
- Host paths (e.g. a project's model files for `api`) go in the
  gitignored `docker-compose.override.yml`, which compose loads automatically.
  The `cli` service is in the `tools` profile, so `up` doesn't start it.
- Image scraper: off unless you start its profile and point the API at it:
  `IMAGE_SCRAPER_URL=image-scraper:50051 docker compose --profile scraper up -d --build`.
  Its browser cookies live in the `scraper-data` volume. There's no display
  in the container, so robot checks can't be solved there.
- "Open in PrusaSlicer" doesn't work from a container; use `npm run dev` for that.
- Served over plain HTTP, so camera scanning only works on `localhost`.
