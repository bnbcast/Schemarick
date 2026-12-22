import sqlite3, subprocess, pathlib
c = sqlite3.connect('/content/factory/manifest.sqlite')
print('DB:', c.execute('SELECT status, COUNT(*) FROM assets GROUP BY status').fetchall())
print('Photos:', len(list(pathlib.Path('/content/factory_out/photos').glob('*.webp'))))
print('Jobs:', subprocess.getoutput('pgrep -a blender'))
