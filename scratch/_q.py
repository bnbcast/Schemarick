
import pathlib
g = sorted(p.name for p in pathlib.Path('/content/cad_glbs').glob('*.glb'))
print('GLBs:', len(g), g)
w = pathlib.Path('/content/cad_work')
print('work:', sorted(str(p.relative_to(w)) for p in w.rglob('*') if p.is_file())[:30])
repo = w / 'espressif-kicad'
print('repo exists:', repo.exists())
if repo.exists():
    hits = [str(p.relative_to(repo)) for p in repo.rglob('*.step')]
    print('step count:', len(hits))
    for h in hits:
        if 'esp32' in h.lower() and any(k in h.lower() for k in ('wroom','wrover','mini')):
            print('  ', h)
