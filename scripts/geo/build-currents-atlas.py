#!/usr/bin/env python3
"""Builds Currents' grid atlas: every named US substation, transmission line and power plant, searchable by name.

Writes public/currents-atlas/index.json (names, voltages, owners, where, which line ends where), one
lines-<STATE>.json per state (each line's route), and details.json (the rarer facts on record: year in
service, conductor, bundle, ratings), which the map reads only when a card is opened. The files are kept in the repo, so the website needs
nothing else; run this by hand, a few times a year, to pick up new construction.

  pip install pyarrow shapely requests
  npm pack us-atlas@3            (in an empty folder, then unpack; US Census state outlines)
  python3 -I scripts/geo/build-currents-atlas.py fetch <work folder>      (about 2 minutes, 1 GB read)
  python3 -I scripts/geo/build-currents-atlas.py build <work folder> <us-atlas>/package/states-10m.json

Source: Overture Maps' infrastructure layer (monthly release, no key), which carries OpenStreetMap's power
network: (c) OpenStreetMap contributors, ODbL. OpenStreetMap maps a line as many short pieces; here the
pieces that meet are joined into one line and named after the substations at its ends.
"""
import collections, concurrent.futures as cf, io, json, math, os, re, sys, time

import pyarrow as pa, pyarrow.compute as pc, pyarrow.parquet as pq, requests, shapely, shapely.affinity

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'public', 'currents-atlas')
BUCKET = 'https://overturemaps-us-west-2.s3.amazonaws.com/'
W, S, E, N = -125.5, 24, -66, 50  # the contiguous states, which is what the map covers
KEEP = ['substation', 'power_line', 'cable', 'plant']


# ---------- fetch ----------
class Ranged(io.RawIOBase):
    """A file on the web read by byte ranges, so only the needed rows and columns are downloaded."""

    def __init__(self, key, size):
        self.url, self.n, self.p, self.http = BUCKET + key, size, 0, requests.Session()

    def seekable(self): return True
    def readable(self): return True
    def tell(self): return self.p
    def size(self): return self.n

    def seek(self, o, w=0):
        self.p = o if w == 0 else self.p + o if w == 1 else self.n + o
        return self.p

    def read(self, n=-1):
        n = self.n - self.p if n < 0 else min(n, self.n - self.p)
        if n <= 0: return b''
        for i in range(5):
            try:
                r = self.http.get(self.url, headers={'Range': f'bytes={self.p}-{self.p + n - 1}'}, timeout=60)
                if r.status_code == 206 and len(r.content) == n:
                    self.p += n
                    return r.content
            except requests.RequestException:
                pass
            time.sleep(1 + i)
        raise IOError(f'could not read {self.url}')


def fetch_part(job):
    i, key, size, work = job
    f = pq.ParquetFile(Ranged(key, size), pre_buffer=True)
    m = f.metadata
    ix = {m.schema.column(j).path: j for j in range(m.num_columns)}
    out = []
    for g in range(m.num_row_groups):
        st = lambda n: m.row_group(g).column(ix[n]).statistics
        if st('bbox.xmin').min > E or st('bbox.xmax').max < W or st('bbox.ymin').min > N or st('bbox.ymax').max < S: continue
        if not pc.any(pc.equal(f.read_row_group(g, columns=['subtype'])['subtype'], 'power')).as_py(): continue
        t = f.read_row_group(g, columns=['names', 'class', 'subtype', 'source_tags', 'sources', 'bbox', 'geometry'])
        x, y = pc.struct_field(t['bbox'], 'xmin'), pc.struct_field(t['bbox'], 'ymin')
        ok = pc.and_(pc.is_in(t['class'], pa.array(KEEP)), pc.and_(pc.and_(pc.greater(x, W), pc.less(x, E)), pc.and_(pc.greater(y, S), pc.less(y, N))))
        t = t.filter(ok)
        if t.num_rows: out.append(t)
    if out: pq.write_table(pa.concat_tables(out), os.path.join(work, f'part{i}.parquet'))
    return i, sum(t.num_rows for t in out)


def fetch(work):
    rel = sorted(re.findall(r'<Prefix>release/([\d.-]+)/</Prefix>', requests.get(BUCKET + '?list-type=2&prefix=release/&delimiter=/').text))[-1]
    x = requests.get(f'{BUCKET}?list-type=2&prefix=release/{rel}/theme=base/type=infrastructure/').text
    jobs = [(i, k, int(n), work) for i, (k, n) in enumerate(re.findall(r'<Key>([^<]+)</Key>.*?<Size>(\d+)', x))]
    with cf.ProcessPoolExecutor(6) as ex:
        for r in ex.map(fetch_part, jobs): print(r, flush=True)
    open(os.path.join(work, 'release.txt'), 'w').write(rel)


# ---------- build ----------
def topo_states(path):
    d = json.load(open(path))
    (sx, sy), (tx, ty) = d['transform']['scale'], d['transform']['translate']
    arcs = []
    for a in d['arcs']:
        x = y = 0
        pts = []
        for dx, dy in a:
            x += dx; y += dy
            pts.append((x * sx + tx, y * sy + ty))
        arcs.append(pts)
    def ring(ids):
        pts = []
        for i in ids:
            a = arcs[i] if i >= 0 else arcs[~i][::-1]
            pts += a[1:] if pts else a
        return pts
    out = {}
    for g in d['objects']['states']['geometries']:
        polys = [g['arcs']] if g['type'] == 'Polygon' else g['arcs']
        out[g['properties']['name']] = shapely.make_valid(shapely.MultiPolygon([shapely.Polygon(ring(p[0]), [ring(h) for h in p[1:]]) for p in polys]))
    return out


ABBR = dict(x.split(':') for x in 'Alabama:AL,Arizona:AZ,Arkansas:AR,California:CA,Colorado:CO,Connecticut:CT,Delaware:DE,District of Columbia:DC,Florida:FL,Georgia:GA,Idaho:ID,Illinois:IL,Indiana:IN,Iowa:IA,Kansas:KS,Kentucky:KY,Louisiana:LA,Maine:ME,Maryland:MD,Massachusetts:MA,Michigan:MI,Minnesota:MN,Mississippi:MS,Missouri:MO,Montana:MT,Nebraska:NE,Nevada:NV,New Hampshire:NH,New Jersey:NJ,New Mexico:NM,New York:NY,North Carolina:NC,North Dakota:ND,Ohio:OH,Oklahoma:OK,Oregon:OR,Pennsylvania:PA,Rhode Island:RI,South Carolina:SC,South Dakota:SD,Tennessee:TN,Texas:TX,Utah:UT,Vermont:VT,Virginia:VA,Washington:WA,West Virginia:WV,Wisconsin:WI,Wyoming:WY'.split(','))


def volts(v):
    """'500000;230000' -> [500, 230]; anything unreadable is left out."""
    out = []
    for x in re.split(r'[;,/]', v or ''):
        try:
            k = float(x) / 1000
        except ValueError:
            continue
        if k >= 1: out.append(int(k) if k == int(k) else round(k, 1))
    return sorted(set(out), reverse=True)


def mw(v):
    m = re.match(r'\s*([\d.,]+)\s*(GW|MW|kW)', v or '', re.I)
    if not m: return 0
    try:
        n = float(m[1].replace(',', ''))
    except ValueError:
        return 0
    return round(n * {'gw': 1000, 'mw': 1, 'kw': 0.001}[m[2].lower()], 1)


tidy = lambda s: re.sub(r'\s+', ' ', s or '').strip()
KM = 111.32


def miles(g):
    c = shapely.get_coordinates(g)
    k = shapely.affinity.scale(g, xfact=KM * math.cos(c[:, 1].mean() * 0.0174533), yfact=KM, origin=(0, 0))
    return k.length * 0.621371


def encode(coords):
    """Google's encoded polyline at 4 decimals (about 10 m)."""
    out, px, py = [], 0, 0
    for x, y in coords:
        X, Y = round(x * 1e4), round(y * 1e4)
        for v in (Y - py, X - px):
            v = ~(v << 1) if v < 0 else v << 1
            while v >= 0x20:
                out.append(chr((0x20 | (v & 0x1F)) + 63)); v >>= 5
            out.append(chr(v + 63))
        px, py = X, Y
    return ''.join(out)


class Union:
    def __init__(self): self.p = {}
    def find(self, a):
        self.p.setdefault(a, a)
        while self.p[a] != a:
            self.p[a] = self.p[self.p[a]]
            a = self.p[a]
        return a
    def join(self, a, b): self.p[self.find(a)] = self.find(b)


def build(work, states_path):
    t = pa.concat_tables([pq.read_table(os.path.join(work, f)) for f in sorted(os.listdir(work)) if re.match(r'part\d+\.parquet$', f)])
    geom = shapely.from_wkb(t['geometry'].to_numpy(zero_copy_only=False))
    kind = t['class'].to_pylist()
    names = [tidy((n or {}).get('primary')) for n in t['names'].to_pylist()]
    tags = [dict(x or []) for x in t['source_tags'].to_pylist()]
    osm = [((s or [{}])[0].get('record_id') or '').split('@')[0] for s in t['sources'].to_pylist()]

    st = topo_states(states_path)
    st_ids = [k for k in st if k in ABBR]
    st_tree = shapely.STRtree([st[k] for k in st_ids])
    regs = [(f['properties']['id'], shapely.make_valid(shapely.from_geojson(json.dumps(f['geometry'])))) for f in json.load(open(os.path.join(HERE, '..', '..', 'src', 'data', 'currents-geo.json')))['regions']['features']]
    rg_tree = shapely.STRtree([g for _, g in regs])

    def locate(pts):
        """State and grid footprint of each point ('' outside the country)."""
        s, r = [''] * len(pts), [''] * len(pts)
        for i, j in zip(*st_tree.query(pts, predicate='within')): s[i] = ABBR[st_ids[j]]
        for i, j in zip(*rg_tree.query(pts, predicate='within')): r[i] = regs[j][0]
        return s, r

    # substations: every one ends lines, only the named ones are listed
    sub = [i for i, k in enumerate(kind) if k == 'substation' and geom[i] is not None]
    s_pt = shapely.centroid(geom[sub])
    s_state, s_reg = locate(s_pt)
    # a fence line is often drawn just inside the last tower, so give each about 80 m of slack
    s_tree = shapely.STRtree(shapely.buffer(shapely.make_valid(geom[sub]), 0.0008, quad_segs=2))

    # lines: 60 kV and up, or named, or with no voltage recorded
    way = []
    for i, k in enumerate(kind):
        if k not in ('power_line', 'cable') or shapely.get_type_id(geom[i]) != 1: continue
        v = volts(tags[i].get('voltage'))
        if v and v[0] < 60: continue
        if not v and k == 'cable' and not names[i]: continue
        way.append((i, v))
    ends = []
    node_ways = collections.defaultdict(list)
    for w, (i, v) in enumerate(way):
        c = shapely.get_coordinates(geom[i])
        a, b = tuple(c[0].round(6)), tuple(c[-1].round(6))
        ends.append((a, b))
        for n in {a, b}: node_ways[n].append(w)
    # a line may also tap another in mid-span: join the two where the end is one of the other's points
    tap = collections.defaultdict(list)
    for w, (i, v) in enumerate(way):
        for p in shapely.get_coordinates(geom[i])[1:-1].round(6):
            p = tuple(p)
            if p in node_ways: tap[p].append(w)
    nodes = list(node_ways)
    at_sub = {}
    # where two yards overlap, the named one wins, then the smaller
    area = shapely.area(geom[sub])
    for n, j in zip(*s_tree.query(shapely.points(nodes), predicate='within')):
        old = at_sub.get(nodes[n])
        rank = lambda q: (not names[sub[q]], bool(re.match(r'\d+(\.\d+)?\s*kV\b', names[sub[q]], re.I)), area[q])
        if old is None or rank(j) < rank(old): at_sub[nodes[n]] = int(j)
    print(len(way), 'pieces of line,', len(nodes), 'ends,', len(at_sub), 'of them in a substation')

    def group(strict):
        """Join pieces of the same voltage that meet outside a substation; strict: only where exactly two meet."""
        u = Union()
        for w in range(len(way)): u.find(w)
        for n, ws in node_ways.items():
            if n in at_sub: continue
            meet = ws + tap.get(n, [])
            if strict and len(meet) != 2: continue
            by = collections.defaultdict(list)
            for w in meet: by[tuple(way[w][1])].append(w)
            if strict and len(by) != 1: continue
            # a double-circuit corridor of two voltages carries on as its higher one
            for ws2 in by.values():
                for w in ws2[1:]: u.join(ws2[0], w)
        g = collections.defaultdict(list)
        for w in range(len(way)): g[u.find(w)].append(w)
        return g

    def stops(ws):
        return sorted({at_sub[n] for w in ws for n in ends[w] if n in at_sub})

    # wiring inside a yard is not a line
    inside = {w for w, (a, b) in enumerate(ends) if at_sub.get(a, -1) == at_sub.get(b, -2) and shapely.length(geom[way[w][0]]) < 0.02}
    # a name of its own: words, not just a circuit number
    called = lambda w: [n for n in (tidy(x) for x in names[way[w][0]].split(';')) if len(re.findall('[A-Za-z]', n)) > 4]
    loose, tight = group(False), group(True)
    tight_of = {w: k for k, ws in tight.items() for w in ws}
    lines, by_name = [], collections.defaultdict(list)
    for ws in loose.values():
        ws = [w for w in ws if w not in inside]
        if not ws: continue
        own = {n for w in ws for n in called(w)}
        if not own and len(stops(ws)) <= 4: lines.append((ws, []))
        elif len(own) == 1 and len(stops(ws)) <= 2: by_name[next(iter(own))].append(ws)
        else:
            # several named lines share towers, or a web of taps: list each name, then the unnamed stretches
            for n in sorted(own): by_name[n].append([w for w in ws if n in called(w)])
            rest = collections.defaultdict(list)
            for w in ws:
                if not called(w): rest[tight_of[w]].append(w)
            lines += [(x, []) for x in rest.values()]
    # the same name on pieces a short gap apart (an unnamed yard, a change of voltage tag) is one line
    for n, parts in by_name.items():
        parts = [p for p in parts if p]
        g = [shapely.MultiLineString([geom[way[w][0]] for w in p]) for p in parts]
        u = Union()
        for i in range(len(parts)): u.find(i)
        for i, j in zip(*shapely.STRtree(g).query(g, predicate='dwithin', distance=0.03)): u.join(int(i), int(j))
        one = collections.defaultdict(list)
        for i, p in enumerate(parts): one[u.find(i)] += p
        lines += [(p, [n]) for p in one.values()]

    ops, op_ix = [], {}
    def op(s):
        s = tidy(s)
        if not s: return -1
        if s not in op_ix:
            op_ix[s] = len(ops); ops.append(s)
        return op_ix[s]

    details = {'lines': {}, 'subs': {}}

    def since(tgs):
        """The dates on record, oldest to newest: '1977', or '1977-2015' where stretches differ."""
        y = sorted({m[0] for x in tgs for m in [re.match(r'(1[89]|20)\d\d', x.get('start_date') or '')] if m})
        return '' if not y else y[0] if y[0] == y[-1] else f'{y[0]}-{y[-1]}'

    def extra(into, key, **facts):
        facts = {k: v for k, v in facts.items() if v}
        if facts: into[key] = facts

    in_us = [i for i in range(len(sub)) if s_state[i]]
    sub_no, S_ = {}, []
    order = sorted((i for i in in_us if names[sub[i]]), key=lambda i: names[sub[i]].lower())
    SK = {'transmission': 't', 'distribution': 'd', 'generation': 'g', 'industrial': 'i', 'traction': 'r', 'transition': 'x', 'switching': 's', 'converter': 'c', 'minor_distribution': 'd', 'compensation': 'p'}
    for i in order:
        tg = tags[sub[i]]
        sub_no[i] = len(S_)
        extra(details['subs'], osm[sub[i]], since=since([tg]), rating=tidy(tg.get('rating'))[:40], ref=tidy(tg.get('ref'))[:30], place=', '.join(x for x in (tidy(tg.get('addr:city')), tidy(tg.get('addr:county'))) if x), indoor=int(tg.get('location') == 'indoor') or '', gas=int(tg.get('gas_insulated') == 'yes') or '', checked=since([{'start_date': tg.get('check_date')}]))
        S_.append([names[sub[i]], volts(tg.get('voltage'))[:4], op(tg.get('operator') or tg.get('owner')), s_state[i], s_reg[i], round(s_pt[i].x, 4), round(s_pt[i].y, 4), SK.get(tg.get('substation', ''), ''), osm[sub[i]]])

    L_, routes = [], collections.defaultdict(dict)
    rows = []
    for ws, own in lines:
        g = shapely.line_merge(shapely.MultiLineString([geom[way[w][0]] for w in ws]))
        rows.append((ws, own, g, shapely.point_on_surface(g)))
    l_state, l_reg = locate([r[3] for r in rows])
    for (ws, own, g, mid), state, reg in zip(rows, l_state, l_reg):
        if not state: continue
        tg = [tags[way[w][0]] for w in ws]
        num = [names[way[w][0]] for w in ws if names[way[w][0]] and not called(w)]
        ref = [n for n, _ in collections.Counter(num + [tidy(x.get('ref')) for x in tg if x.get('ref')]).most_common(2)]
        at = [sub_no[i] for i in stops(ws) if i in sub_no]
        # searchable means it has a name of its own, or a named substation at an end
        if not own and not at and not ref: continue
        length = miles(g)
        if length < (0.3 if len(at) > 1 or own else 1): continue
        most = lambda key: next((v for v, _ in collections.Counter(x[key] for x in tg if x.get(key)).most_common(1)), '')
        kv = max((way[w][1] for w in ws), key=lambda v: v[0] if v else 0)
        circuits = max([int(x['circuits']) for x in tg if str(x.get('circuits', '')).isdigit()] or [0])
        under = all(kind[way[w][0]] == 'cable' for w in ws)
        k = len(L_)
        by_len = collections.Counter()
        for w, x in zip(ws, tg): by_len[x.get('start_date', '')[:4]] += shapely.length(geom[way[w][0]])
        total = sum(by_len.values()) or 1
        dated = 1 - by_len[''] / total
        ug = sum(shapely.length(geom[way[w][0]]) for w, x in zip(ws, tg) if kind[way[w][0]] == 'cable') / total
        volt = max((x.get('frequency', '') for x in tg), key=lambda f: f == '0')
        operators = [v for v, _ in collections.Counter(tidy(x.get('operator')) for x in tg if x.get('operator')).most_common(3)]
        extra(details['lines'], osm[way[ws[0]][0]], since=since(tg), part=round(dated * 100) if 0 < dated < 0.9 else '', bundle=most('wires')[:20], conductor=', '.join(sorted({tidy(x['conductor'])[:40] for x in tg if x.get('conductor')})[:3]), cables=most('cables')[:12], dc=int(volt == '0') or '', under=round(ug * 100) if 0.01 < ug < 0.99 else '', owner=tidy(most('owner'))[:60], operators=operators if len(operators) > 1 else '', alt=tidy(most('alt_name'))[:80], system=most('transmission_system')[:20], checked=since([{'start_date': x.get('check_date')} for x in tg]))
        L_.append([own, ref, at, kv[:3], op(most('operator') or most('owner')), state, reg, round(length, 1), round(mid.x, 3), round(mid.y, 3), circuits, int(under), osm[way[ws[0]][0]]])
        simple = shapely.simplify(g, 0.0006)
        parts = [encode(shapely.get_coordinates(p)) for p in shapely.get_parts(simple)]
        routes[state][k] = parts

    P_ = []
    pl = [i for i, k in enumerate(kind) if k == 'plant' and names[i] and geom[i] is not None]
    p_pt = shapely.centroid(geom[pl])
    p_state, p_reg = locate(p_pt)
    for i, p, s, r in sorted(zip(pl, p_pt, p_state, p_reg), key=lambda x: names[x[0]].lower()):
        if not s: continue
        tg = tags[i]
        P_.append([names[i], mw(tg.get('plant:output:electricity')), (tg.get('plant:source') or '').split(';')[0], op(tg.get('operator') or tg.get('owner')), s, r, round(p.x, 4), round(p.y, 4), (tg.get('start_date') or '')[:4], tg.get('ref:US:EIA', '').split(';')[0], osm[i]])

    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT): os.remove(os.path.join(OUT, f))
    dump = lambda name, v: json.dump(v, open(os.path.join(OUT, name), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    dump('index.json', {'release': open(os.path.join(work, 'release.txt')).read().strip(), 'ops': ops, 'subs': S_, 'lines': L_, 'plants': P_})
    # two lines that begin with the same piece can't be told apart by it: say nothing about either
    for key, n in collections.Counter(l[12] for l in L_).items():
        if n > 1: details['lines'].pop(key, None)
    dump('details.json', details)
    for s, v in routes.items(): dump(f'lines-{s}.json', v)
    print(len(S_), 'substations,', len(L_), 'lines,', len(P_), 'plants')


if __name__ == '__main__':
    fetch(sys.argv[2]) if sys.argv[1] == 'fetch' else build(sys.argv[2], sys.argv[3])
