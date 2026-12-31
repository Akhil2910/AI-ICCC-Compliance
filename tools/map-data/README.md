# How the map data was made

Only needed to refresh the streets in `data/osm` or the built-in boundaries. The app itself does not use this folder.

Source: the OpenStreetMap part of Overture Maps, release 2026-12-16, © OpenStreetMap contributors, ODbL. For a newer release, change the date in `1-download.py` and `4-download-boundaries.py` and the credit text of the app.

Needs Python with `pyarrow` and `shapely`, and Node.js with `geojson-vt` and `vt-pbf`. Downloads about 400 MB into `work/`.

```
pip install pyarrow shapely
npm install --no-save geojson-vt vt-pbf
python 1-download.py transportation segment subtype,class,routes
python 1-download.py base water
python 1-download.py base land_use subtype
python 1-download.py divisions division class
python 1-download.py buildings building
python 2-cut.py work/ulbs
node 3-tiles.mjs work/ulbs ../../data/osm
python 4-download-boundaries.py
python 5-boundaries.py
```

Empty `data/osm` before step 3, or old tiles stay. The scripts keep only what is inside the 26 ULB boundaries.
