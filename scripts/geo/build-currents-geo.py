"""One-off: builds src/data/currents-geo.json, the approximate footprints of the
seven RTO/ISO markets and the non-market planning regions.

Inputs (all public):
  hierarchy.csv, county2zone.csv   NREL ReEDS (github.com/NREL/ReEDS-2.0, inputs/), BSD-3-Clause:
                                   county -> model zone -> transmission planning region
  counties.json                    U.S. Census county outlines (public domain), as GeoJSON keyed by FIPS
                                   (github.com/plotly/datasets, geojson-counties-fips.json)

Counties are merged by planning region and simplified. Footprints are county-level
approximations: good for a map overlay, not for settling who serves a given town.

  pip install shapely && python3 build-currents-geo.py   (with the three inputs beside it)
"""
import csv
import json

from shapely.geometry import MultiPolygon, mapping, shape
from shapely.ops import unary_union

h = {r["ba"]: r for r in csv.DictReader(open("hierarchy.csv"))}
c2z = {r["FIPS"].zfill(5): r["ba"] for r in csv.DictReader(open("county2zone.csv"))}
groups = {}
for f in json.load(open("counties.json"))["features"]:
    ba = c2z.get(f["id"])
    if not ba:
        continue
    r = h[ba]
    g = shape(f["geometry"]).buffer(0)
    groups.setdefault(r["transreg"], []).append(g)


def rnd(o):
    return [rnd(x) for x in o] if isinstance(o, (list, tuple)) else round(o, 2)


def merged(gs, tol):
    u = unary_union(gs).buffer(0.02).buffer(-0.02).simplify(tol)
    if u.geom_type == "MultiPolygon":
        parts = [p for p in u.geoms if p.area > 0.05]
        u = MultiPolygon(parts) if len(parts) > 1 else parts[0]
    return u


def feature(u, props):
    c = u.representative_point()
    m = mapping(u)
    m["coordinates"] = rnd(m["coordinates"])
    return {"type": "Feature", "properties": {**props, "c": [round(c.x, 2), round(c.y, 2)]}, "geometry": m}


regions = [feature(u, {"id": k, "bbox": [round(x, 2) for x in u.bounds]}) for k, u in ((k, merged(gs, 0.04)) for k, gs in groups.items())]
json.dump({"regions": {"type": "FeatureCollection", "features": regions}}, open("currents-geo.json", "w"), separators=(",", ":"))
