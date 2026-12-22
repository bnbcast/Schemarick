import os
import runpy

os.environ["FORCE"] = "1"
runpy.run_path("/content/colab_mcu_kicad_batch.py", run_name="__main__")
