import subprocess
for c in [
    "apt-cache search kicad | sort",
    "apt-cache show kicad | grep -E '^(Package|Version|Depends|Recommends|Suggests|Size|Installed-Size):'",
    "apt-cache policy kicad-library-all kicad-library-footprints kicad-symbols kicad-footprints kicad-packages3d kicad-library-packages3d kicad-library-symbols",
]:
    print("$", c, flush=True)
    p = subprocess.run(c, shell=True, text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    print(p.stdout[:4000], flush=True)
