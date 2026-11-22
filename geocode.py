#!/usr/bin/env python3
"""Geocodifica los lugares de data/*.tsv y guarda data/geocache.json."""
import csv, glob, json, os, re, time, urllib.parse, urllib.request

CACHE = 'data/geocache.json'
UA = 'tramontana-viewer/1.0 (TU_EMAIL)'
COORD = re.compile(r'^\s*-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?\s*$')

def variants(text):
    """Consultas de más a menos precisas: limpia paréntesis y va quitando el primer componente."""
    base = text.split(' – ')[0].split(' - ')[0]
    base = re.sub(r'\s*\([^)]*\)', '', base)
    parts = [p.strip() for p in base.split(',') if p.strip()]
    return [', '.join(parts[i:]) for i in range(max(1, len(parts) - 1))]

def geocode(q):
    url = 'https://nominatim.openstreetmap.org/search?' + urllib.parse.urlencode(
        {'q': q, 'format': 'jsonv2', 'limit': 1})
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=20) as r:
        data = json.load(r)
    return (float(data[0]['lat']), float(data[0]['lon'])) if data else None

cache = json.load(open(CACHE, encoding='utf-8')) if os.path.exists(CACHE) else {}

places = set()
for f in glob.glob('data/*.tsv'):
    with open(f, encoding='utf-8-sig', newline='') as fh:
        rows = list(csv.DictReader(fh, delimiter='\t'))
    for row in rows:
        for k, v in row.items():
            if k and k.startswith('Geolocation'):
                v = (v or '').strip()
                if v and not COORD.match(v) and 'east=' not in v.lower():
                    places.add(v)

pending = [p for p in sorted(places) if not cache.get(p)]
print(len(places), 'lugares,', len(pending), 'por resolver')

for p in pending:
    found = None
    for q in variants(p):
        try:
            found = geocode(q)
        except Exception as e:
            print('  error con', q, '->', e)
        time.sleep(1.1)
        if found:
            cache[p] = [found[0], found[1], q]
            print('OK  ', p, '->', q, found)
            break
    if not found:
        cache[p] = None
        print('FALLO', p)
    json.dump(cache, open(CACHE, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
