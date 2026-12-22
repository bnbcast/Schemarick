import subprocess
p = subprocess.run("apt-cache show kicad-footprints kicad-symbols kicad-packages3d kicad-templates 2>/dev/null | grep -E '^(Package|Version|Size|Installed-Size):'", shell=True, text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
print(p.stdout, flush=True)
