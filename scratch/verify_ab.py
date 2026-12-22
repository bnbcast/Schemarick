import json, pathlib, sqlite3, time

specs = json.loads(pathlib.Path('/content/stage1_specs.json').read_text(encoding='utf-8'))
ab = [s for s in specs if s['route'] in ('ROUTE_A_CAD_CYCLES', 'ROUTE_B_PARAMETRIC_CYCLES')]
ab_slugs = {s['slug'] for s in ab}
c = sqlite3.connect('/content/factory/manifest.sqlite')
db = {r[0]: r[1:] for r in c.execute('SELECT slug, route, status, width, height, bytes, updated_at FROM assets').fetchall()}
print('DB total rows:', len(db))
from collections import Counter
print('DB status:', Counter(v[1] for v in db.values()))
print('DB route:', Counter(v[0] for v in db.values()))

missing_db = sorted(ab_slugs - set(db))
extra_db = sorted(set(db) - ab_slugs)
print('A+B specs:', len(ab_slugs), '| missing in DB:', len(missing_db), missing_db[:20])
print('Extra DB slugs (not A+B):', len(extra_db), extra_db[:20])

out = pathlib.Path('/content/factory_out')
for sub, pattern, need in [
    ('photos', '*.webp', {f'{s}.webp' for s in ab_slugs}),
    ('hires', '*_board.webp', {f'{s}_board.webp' for s in ab_slugs}),
    ('pins', '*_pins.json', {f'{s}_pins.json' for s in ab_slugs}),
    ('qa', '*_qa_report.json', {f'{s}_qa_report.json' for s in ab_slugs}),
]:
    d = out / sub
    files = {p.name for p in d.glob(pattern)} if d.exists() else set()
    miss = sorted(need - files)
    print(f'{sub}: {len(files)} files | missing {len(miss)} {miss[:10]}')

# Size/quality sanity
photos = out / 'photos'
bad = []
sizes = []
for s in sorted(ab_slugs):
    p = photos / f'{s}.webp'
    if p.exists():
        sz = p.stat().st_size
        sizes.append(sz)
        if sz < 1500:
            bad.append((s, sz))
print('Photo bytes min/median/max:', min(sizes), sorted(sizes)[len(sizes)//2], max(sizes))
print('Suspiciously small photos (<1.5KB):', bad[:20], 'count', len(bad))

# Check pins json pin count vs spec pinCount
pin_bad = []
for s in ab:
    pp = out / 'pins' / f"{s['slug']}_pins.json"
    if pp.exists():
        doc = json.loads(pp.read_text(encoding='utf-8'))
        if len(doc.get('pins', [])) != s.get('pinCount'):
            pin_bad.append((s['slug'], len(doc.get('pins', [])), s.get('pinCount')))
print('Pin count mismatches:', len(pin_bad), pin_bad[:15])

# updated_at range
ups = [v[5] for v in db.values() if v[5]]
print('updated_at min/max:', time.strftime('%H:%M:%S', time.gmtime(min(ups))), time.strftime('%H:%M:%S', time.gmtime(max(ups))), 'span_s', round(max(ups)-min(ups), 1))

# Route A used CAD or fallback
ra = [s['slug'] for s in ab if s['route'] == 'ROUTE_A_CAD_CYCLES']
ra_routes = {s: (db.get(s) or ['?'])[0] for s in ra}
print('Route A source routes:', Counter(ra_routes.values()))
cad_dir = pathlib.Path('/content/cad_glbs')
print('CAD GLBs present:', len(list(cad_dir.glob('*.glb'))) if cad_dir.exists() else 'no dir')
print('Other /content items:', sorted(p.name for p in pathlib.Path('/content').iterdir())[:40])
print('Factory dir:', sorted(p.name for p in pathlib.Path('/content/factory').iterdir()))
import subprocess
print('Processes:', subprocess.getoutput('ps aux | grep -E "blender|colab_|python" | grep -v grep | head -20'))
