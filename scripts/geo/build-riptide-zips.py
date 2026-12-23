#!/usr/bin/env python3
"""Builds Riptide's ZIP code lookup: public/riptide/zips-<first digit>.json, {"11954": [lat, lng, "Montauk", "NY"]}.

Run by hand when ZIP codes change (rarely); the files are kept in the repo.
  npm pack zipcodes-us us-zips   (in an empty folder, then unpack both)
  python3 -I scripts/geo/build-riptide-zips.py US.txt array.js
US.txt is GeoNames' postal code file (CC BY 4.0, geonames.org), as carried by the zipcodes-us package.
array.js (us-zips, MIT, US Census points) fills in Puerto Rico and the islands, which that file leaves out.
"""
import json, os, re, sys

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'riptide')
zips = {}
for line in open(sys.argv[1], encoding='utf-8'):
    f = line.rstrip('\n').split('\t')
    if len(f) > 10 and f[4] and f[9]:
        zips.setdefault(f[1], [round(float(f[9]), 3), round(float(f[10]), 3), f[2], f[4]])
for m in re.finditer(r'\{[^{}]*\}', open(sys.argv[2], encoding='utf-8').read()):
    s = m.group(0)
    z = re.search(r'\b(\d{5})\b', s)
    lat = re.search(r'lat\w*"?\s*:\s*(-?[\d.]+)', s)
    lng = re.search(r'(?:lng|lon\w*)"?\s*:\s*(-?[\d.]+)', s)
    if z and lat and lng and z.group(1) not in zips:
        code = z.group(1)
        st = 'VI' if code.startswith('008') else 'PR' if code[:3] in ('006', '007', '009') else 'GU' if code.startswith('969') else ''
        zips[code] = [round(float(lat.group(1)), 3), round(float(lng.group(1)), 3), '', st]
for d in '0123456789':
    part = {k: v for k, v in sorted(zips.items()) if k[0] == d}
    with open(os.path.join(OUT, f'zips-{d}.json'), 'w', encoding='utf-8') as fh:
        json.dump(part, fh, ensure_ascii=False, separators=(',', ':'))
print(len(zips), 'ZIP codes')
