import os, pathlib, subprocess, tarfile, time

t0 = time.time()
out_dir = pathlib.Path('/content/factory_out')
print('du:', subprocess.getoutput('du -sh /content/factory_out /content/factory /content/existing_photos /content/existing_photos.tar.gz /content/cad_glbs 2>&1'))

# Verify DB snapshot before packing
import sqlite3
c = sqlite3.connect('/content/factory/manifest.sqlite')
print('DB status:', c.execute('SELECT status, COUNT(*) FROM assets GROUP BY status').fetchall())
c.close()

# Pack A+B checkpoint (manifest + factory_out)
tar_path = pathlib.Path('/content/ab_checkpoint.tar.gz')
with tarfile.open(tar_path, 'w:gz') as tf:
    tf.add('/content/factory/manifest.sqlite', arcname='manifest.sqlite')
    for sub in ('photos', 'hires', 'pins', 'qa'):
        tf.add(out_dir / sub, arcname=f'factory_out/{sub}')
print('ab_checkpoint bytes:', tar_path.stat().st_size, 'in', round(time.time() - t0, 1), 's')

# Inspect existing_photos layout (already in repo public/) and tar contents
ex = pathlib.Path('/content/existing_photos')
print('existing_photos:', len(list(ex.glob('*.webp'))), 'webp; meta:', (ex / 'verified-photos.json').exists())
ex_tar = pathlib.Path('/content/existing_photos.tar.gz')
print('existing_photos.tar.gz bytes:', ex_tar.stat().st_size if ex_tar.exists() else 'MISSING')
if ex_tar.exists():
    with tarfile.open(ex_tar, 'r:gz') as tf:
        names = tf.getnames()
        print('ex_tar entries:', len(names), names[:4])
